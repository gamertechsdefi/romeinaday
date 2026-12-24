/**
 * Names, passwords and tokens. A player begins as a guest, known only by the
 * token in their browser; taking a name and a password lets them sign in to
 * the same life from anywhere. No email is asked for, so a forgotten password
 * is replaced with the recovery code given when the name was taken.
 *
 * Tokens and recovery codes are long and random: a plain hash of them is
 * enough. Passwords are not, and go through scrypt.
 */
import {
  createHash,
  randomBytes,
  randomInt,
  type ScryptOptions,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("base64url");

export const newToken = () => randomBytes(32).toString("base64url");

/** No 0/O or 1/I/L, which people misread. */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A code to write down: XXXX-XXXX-XXXX-XXXX. */
export function newRecoveryCode() {
  const four = () =>
    Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(
      "",
    );
  return [four(), four(), four(), four()].join("-");
}

/** As typed: any case, with or without the dashes. */
export function hashRecoveryCode(code: string) {
  return hashToken(code.toUpperCase().replace(/[^A-Z0-9]/g, ""));
}

const COST: ScryptOptions = { N: 16384, r: 8, p: 5 };
const KEY_BYTES = 32;

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_BYTES, COST, (e, key) =>
      e ? reject(e) : resolve(key),
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `s1$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** Checked against nothing when there is no such player, to take as long. */
export async function checkPassword(password: string, stored: string | null) {
  const [version, salt, key] = (stored ?? "").split("$");
  const known = version === "s1" && !!salt && !!key;
  const got = await derive(
    password,
    known ? Buffer.from(salt, "base64url") : Buffer.alloc(16),
  );
  if (!known) return false;
  const want = Buffer.from(key, "base64url");
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Allows `max` tries for each key in each window of time. */
export function limiter(max: number, windowMs: number) {
  const tries = new Map<string, { n: number; until: number }>();
  return (key: string) => {
    const t = Date.now();
    if (tries.size > 10_000)
      for (const [k, v] of tries) if (v.until < t) tries.delete(k);
    const seen = tries.get(key);
    if (!seen || seen.until < t) {
      tries.set(key, { n: 1, until: t + windowMs });
      return true;
    }
    seen.n++;
    return seen.n <= max;
  };
}
