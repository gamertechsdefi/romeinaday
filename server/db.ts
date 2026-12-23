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
  playerByToken(tokenHash: string): Promise<string | null>;
  createPlayer(id: string, tokenHash: string): Promise<void>;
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
];

function make(
  query: Query,
  transaction: (fn: (q: Query) => Promise<void>) => Promise<void>,
  close: () => Promise<void>,
): Db {
  return {
    async playerByToken(tokenHash) {
      const { rows } = await query(
        "update players set last_seen = now() where token_hash = $1 returning id",
        [tokenHash],
      );
      return (rows[0]?.id as string | undefined) ?? null;
    },
    async createPlayer(id, tokenHash) {
      await query("insert into players (id, token_hash) values ($1, $2)", [
        id,
        tokenHash,
      ]);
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

/** Open the database, creating the tables if they are not there. */
export async function openDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  let db: Db;
  let query: Query;
  if (url) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: url, max: 10 });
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
