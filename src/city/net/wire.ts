/**
 * Where the other players are, packed small: these messages are nearly all
 * the game sends. Each is bytes carried as base64 text, which for messages
 * this short costs less than Socket.IO's two-part binary ones.
 *
 * - "near", up to NEAR_RATE a second: the few nearest players, to the
 *   centimetre, measured from the player it is sent to. Only those who have
 *   moved are in it, but for a full one now and then, which also says who is
 *   still near.
 * - "far", every FAR_EVERY_MS: everyone else in the city, to the metre, for
 *   the map.
 *
 * Players go by a number, theirs while they are in the city; the "who"
 * message gives the name and looks that go with it.
 */

export type NearPlayer = {
  n: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  flags: number;
};
export type Near = {
  /** Server time, ms. */
  t: number;
  /** Lists everyone near, not only those who moved. */
  full: boolean;
  players: NearPlayer[];
};
export type FarPlayer = { n: number; x: number; z: number };

const HEAD = 17;
const EACH_NEAR = 11;
const EACH_FAR = 6;
const TURN = Math.PI * 2;
/** Farther than this from the one it is sent to, a player can't be packed. */
export const NEAR_REACH = 325;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.round(v)));

function toText(view: DataView) {
  let s = "";
  for (let i = 0; i < view.byteLength; i++)
    s += String.fromCharCode(view.getUint8(i));
  return btoa(s);
}

function toView(text: string) {
  const s = atob(text);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new DataView(bytes.buffer);
}

export function packNear(m: Near, from: { x: number; z: number }) {
  const v = new DataView(new ArrayBuffer(HEAD + m.players.length * EACH_NEAR));
  const ox = Math.round(from.x * 100);
  const oz = Math.round(from.z * 100);
  v.setFloat64(0, m.t);
  v.setUint8(8, m.full ? 1 : 0);
  v.setInt32(9, ox);
  v.setInt32(13, oz);
  m.players.forEach((p, i) => {
    const o = HEAD + i * EACH_NEAR;
    v.setUint16(o, p.n);
    v.setInt16(o + 2, clamp(p.x * 100 - ox, -32768, 32767));
    v.setInt16(o + 4, clamp(p.z * 100 - oz, -32768, 32767));
    v.setInt16(o + 6, clamp(p.y * 100, -32768, 32767));
    v.setUint8(o + 8, Math.round((p.yaw / TURN) * 256) & 255);
    v.setUint8(o + 9, clamp(p.speed * 10, 0, 255));
    v.setUint8(o + 10, p.flags);
  });
  return toText(v);
}

export function unpackNear(text: string): Near {
  const v = toView(text);
  const ox = v.getInt32(9);
  const oz = v.getInt32(13);
  const players: NearPlayer[] = [];
  for (let o = HEAD; o + EACH_NEAR <= v.byteLength; o += EACH_NEAR)
    players.push({
      n: v.getUint16(o),
      x: (ox + v.getInt16(o + 2)) / 100,
      z: (oz + v.getInt16(o + 4)) / 100,
      y: v.getInt16(o + 6) / 100,
      yaw: (v.getUint8(o + 8) / 256) * TURN,
      speed: v.getUint8(o + 9) / 10,
      flags: v.getUint8(o + 10),
    });
  return { t: v.getFloat64(0), full: v.getUint8(8) === 1, players };
}

export function packFar(players: FarPlayer[]) {
  const v = new DataView(new ArrayBuffer(players.length * EACH_FAR));
  players.forEach((p, i) => {
    v.setUint16(i * EACH_FAR, p.n);
    v.setInt16(i * EACH_FAR + 2, clamp(p.x, -32768, 32767));
    v.setInt16(i * EACH_FAR + 4, clamp(p.z, -32768, 32767));
  });
  return toText(v);
}

export function unpackFar(text: string): FarPlayer[] {
  const v = toView(text);
  const players: FarPlayer[] = [];
  for (let o = 0; o + EACH_FAR <= v.byteLength; o += EACH_FAR)
    players.push({
      n: v.getUint16(o),
      x: v.getInt16(o + 2),
      z: v.getInt16(o + 4),
    });
  return players;
}
