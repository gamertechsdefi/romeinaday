/**
 * Where accounts and lives are kept: PostgreSQL. With DATABASE_URL set (RDS
 * in production) through `pg`; without, an embedded Postgres (PGlite) in a
 * folder on disk, so development needs no database server. The same SQL
 * runs on both.
 *
 * A life is stored whole (JSON); every coin in or out is also written, once,
 * to an append-only ledger, which is the record to check a purse against.
 */
import type { LedgerEntry, Life } from "../src/city/life/model";

type Rows = { rows: Record<string, unknown>[] };
type Query = (sql: string, params?: unknown[]) => Promise<Rows>;

export type Db = {
  /** The account a session token belongs to (its hash is what is stored). */
  playerByToken(
    tokenHash: string,
  ): Promise<{ id: string; username: string | null } | null>;
  /** A new guest, signed in with this token. */
  createPlayer(id: string, tokenHash: string): Promise<void>;
  /** Sign another browser in to an account, or out of it. */
  addSession(playerId: string, tokenHash: string): Promise<void>;
  endSession(tokenHash: string): Promise<void>;
  /** Give a guest a name and password: false if the name is taken. */
  register(
    playerId: string,
    username: string,
    passwordHash: string,
    recoveryHash: string,
  ): Promise<boolean>;
  playerByName(
    username: string,
  ): Promise<{ id: string; passwordHash: string } | null>;
  /** Swap a recovery code for a new password and code, signing out everywhere. */
  recover(
    username: string,
    recoveryHash: string,
    next: { passwordHash: string; recoveryHash: string },
  ): Promise<string | null>;
  loadLife(playerId: string): Promise<{ lifeId: string; life: unknown } | null>;
  /** Store the life, and the ledger entries not yet written. */
  saveLife(
    playerId: string,
    lifeId: string,
    life: Life,
    entries: LedgerEntry[],
  ): Promise<void>;
  forgetLife(playerId: string): Promise<void>;
  close(): Promise<void>;
};

const SCHEMA = [
  `create table if not exists players (
    id uuid primary key,
    token_hash text unique not null,
    created_at timestamptz not null default now(),
    last_seen timestamptz not null default now()
  )`,
  `create table if not exists lives (
    player_id uuid primary key references players(id) on delete cascade,
    life_id uuid not null,
    data jsonb not null,
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists ledger (
    life_id uuid not null,
    player_id uuid not null references players(id) on delete cascade,
    entry integer not null,
    day integer not null,
    hour real not null,
    amount integer not null,
    what text not null,
    at timestamptz not null default now(),
    primary key (life_id, entry)
  )`,
  "create index if not exists ledger_player on ledger (player_id)",
  // Accounts with a name, signed in on any number of browsers.
  "alter table players add column if not exists username text",
  "alter table players add column if not exists password_hash text",
  "alter table players add column if not exists recovery_hash text",
  "create unique index if not exists players_username on players (username)",
  `create table if not exists sessions (
    token_hash text primary key,
    player_id uuid not null references players(id) on delete cascade,
    created_at timestamptz not null default now()
  )`,
  "create index if not exists sessions_player on sessions (player_id)",
  // Each player's one token used to be kept with them: move it over, once.
  "alter table players alter column token_hash drop not null",
  `insert into sessions (token_hash, player_id)
    select token_hash, id from players where token_hash is not null
    on conflict do nothing`,
  "update players set token_hash = null where token_hash is not null",
];

function make(
  query: Query,
  transaction: (fn: (q: Query) => Promise<void>) => Promise<void>,
  close: () => Promise<void>,
): Db {
  return {
    async playerByToken(tokenHash) {
      const { rows } = await query(
        `update players p set last_seen = now() from sessions s
         where s.token_hash = $1 and p.id = s.player_id
         returning p.id, p.username`,
        [tokenHash],
      );
      const row = rows[0];
      return row
        ? {
            id: row.id as string,
            username: (row.username as string | null) ?? null,
          }
        : null;
    },
    async createPlayer(id, tokenHash) {
      await transaction(async (q) => {
        await q("insert into players (id) values ($1) on conflict do nothing", [
          id,
        ]);
        await q(
          `insert into sessions (token_hash, player_id) values ($1, $2)
           on conflict do nothing`,
          [tokenHash, id],
        );
      });
    },
    async addSession(playerId, tokenHash) {
      await query(
        "insert into sessions (token_hash, player_id) values ($1, $2)",
        [tokenHash, playerId],
      );
    },
    async endSession(tokenHash) {
      await query("delete from sessions where token_hash = $1", [tokenHash]);
    },
    async register(playerId, username, passwordHash, recoveryHash) {
      try {
        const { rows } = await query(
          `update players
           set username = $2, password_hash = $3, recovery_hash = $4
           where id = $1 and username is null returning id`,
          [playerId, username, passwordHash, recoveryHash],
        );
        return rows.length > 0;
      } catch (e) {
        // Unique violation: someone has the name.
        if ((e as { code?: string }).code === "23505") return false;
        throw e;
      }
    },
    async playerByName(username) {
      const { rows } = await query(
        "select id, password_hash from players where username = $1",
        [username],
      );
      const row = rows[0];
      return row
        ? { id: row.id as string, passwordHash: row.password_hash as string }
        : null;
    },
    async recover(username, recoveryHash, next) {
      let id: string | null = null;
      await transaction(async (q) => {
        const { rows } = await q(
          `update players set password_hash = $3, recovery_hash = $4
           where username = $1 and recovery_hash = $2 returning id`,
          [username, recoveryHash, next.passwordHash, next.recoveryHash],
        );
        id = (rows[0]?.id as string | undefined) ?? null;
        if (id) await q("delete from sessions where player_id = $1", [id]);
      });
      return id;
    },
    async loadLife(playerId) {
      const { rows } = await query(
        "select life_id, data from lives where player_id = $1",
        [playerId],
      );
      const row = rows[0];
      if (!row) return null;
      const data =
        typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      return { lifeId: row.life_id as string, life: data };
    },
    async saveLife(playerId, lifeId, life, entries) {
      await transaction(async (q) => {
        await q(
          `insert into lives (player_id, life_id, data, updated_at)
           values ($1, $2, $3, now())
           on conflict (player_id) do update
           set life_id = excluded.life_id, data = excluded.data, updated_at = now()`,
          [playerId, lifeId, JSON.stringify(life)],
        );
        for (const e of entries) {
          await q(
            `insert into ledger (life_id, player_id, entry, day, hour, amount, what)
             values ($1, $2, $3, $4, $5, $6, $7)
             on conflict do nothing`,
            [lifeId, playerId, e.id, e.day, e.hour, e.amount, e.what],
          );
        }
      });
    },
    async forgetLife(playerId) {
      // The ledger stays: it is the record of what was paid.
      await query("delete from lives where player_id = $1", [playerId]);
    },
    close,
  };
}

export function usesPostgres() {
  return !!(process.env.DATABASE_URL || process.env.PGHOST);
}

/** Open the database, creating the tables if they are not there. */
export async function openDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  let db: Db;
  let query: Query;
  if (usesPostgres()) {
    const { default: pg } = await import("pg");
    // Without a URL, `pg` reads PGHOST, PGUSER, PGPASSWORD, PGSSLMODE…
    const pool = new pg.Pool({
      ...(url ? { connectionString: url } : {}),
      max: 10,
      connectionTimeoutMillis: 10_000,
    });
    // An idle connection dropped (the database restarting) is replaced on
    // the next query; unheard, the error would end the process.
    pool.on("error", (e) => console.error("database connection lost", e));
    query = (sql, params) => pool.query(sql, params as unknown[]);
    db = make(
      query,
      async (fn) => {
        const client = await pool.connect();
        try {
          await client.query("begin");
          await fn((sql, params) => client.query(sql, params as unknown[]));
          await client.query("commit");
        } catch (e) {
          await client.query("rollback");
          throw e;
        } finally {
          client.release();
        }
      },
      () => pool.end(),
    );
  } else {
    // A container's disk goes with it, and the lives on it.
    if (process.env.NODE_ENV === "production")
      throw new Error("Set DATABASE_URL or PGHOST: lives need a real database");
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR ?? "./server/.data/pg";
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir, { recursive: true });
    const lite = await PGlite.create(dir);
    query = (sql, params) => lite.query(sql, params as unknown[]);
    db = make(
      query,
      async (fn) => {
        await lite.transaction(async (tx) => {
          await fn((sql, params) => tx.query(sql, params as unknown[]));
        });
      },
      () => lite.close(),
    );
  }
  for (const sql of SCHEMA) await query(sql);
  return db;
}
