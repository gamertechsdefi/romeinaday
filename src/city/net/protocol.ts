/**
 * What the browser and the game server say to each other over Socket.IO.
 * Types only (and a few limits both sides keep), shared by both.
 *
 * The server holds every life and applies the rules (life/model.ts) to it;
 * the browser moves its player, sends where it is, asks for actions, and
 * draws what the server tells it: its life, and the other players nearby.
 */
import type {
  Action,
  Character,
  DaySummary,
  Life,
  TravelMode,
} from "../life/model";

/** Moves a second sent by the browser, and snapshots a second sent back. */
export const MOVE_RATE = 10;
export const SNAPSHOT_RATE = 10;
/** Others are sent to a player within this many metres. */
export const SEE_RADIUS = 300;
/** Chat: the longest line, and the fewest milliseconds between lines. */
export const CHAT_MAX = 160;
export const CHAT_GAP = 800;

/** A player as others see them: no account, only a name and a body. */
export type PublicPlayer = {
  /** A short id for this visit, not the account. */
  id: string;
  name: string;
  look: Pick<Character, "sex" | "skin" | "hair" | "hairColor">;
};

/** One player in a snapshot: [id, x, y, z, yaw, speed, flags]. */
export type Seen = [string, number, number, number, number, number, number];
/** Bits of Seen's flags. */
export const FLAG = { sack: 1, basket: 2, airborne: 4, sitting: 8, asleep: 16 };

export type Move = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  flags: number;
};

export type ChatLine = {
  id: number;
  from: string;
  name: string;
  text: string;
  /** Server time, ms. */
  at: number;
};

export type Welcome = {
  token: string;
  life: Life | null;
  /** The world's clock: its epoch, and the server's time now (ms). */
  epoch: number;
  now: number;
};

export type Entered = {
  instance: { id: string; name: string; players: number; capacity: number };
  you: PublicPlayer;
  roster: PublicPlayer[];
  life: Life;
  /** Last night's reckoning, if the player was away over a night. */
  summary: DaySummary | null;
  chat: ChatLine[];
};

export type Ack<T = undefined> =
  | ({ ok: true } & (T extends undefined ? unknown : { data: T }))
  | { ok: false; reason: string };

export type ClientToServer = {
  hello: (token: string | null, reply: (w: Welcome) => void) => void;
  create: (character: Character, reply: (a: Ack<Life>) => void) => void;
  enter: (reply: (a: Ack<Entered>) => void) => void;
  leave: () => void;
  forget: (reply: (a: Ack) => void) => void;
  move: (m: Move) => void;
  act: (action: Action, reply: (a: Ack) => void) => void;
  travel: (to: string, mode: TravelMode, reply: (a: Ack) => void) => void;
  wake: () => void;
  chat: (text: string) => void;
};

/** Something that happened to the player's life, for a toast. */
export type LifeEvent = { text: string; amount?: number; bad?: boolean };

export type ServerToClient = {
  life: (life: Life) => void;
  events: (events: LifeEvent[]) => void;
  /** Put the player here (a journey's end, home at dawn, or a correction). */
  teleport: (at: { x: number; z: number; yaw: number; y?: number }) => void;
  /** Hunger and rest, each second: cheaper than the whole life. */
  needs: (hunger: number, energy: number) => void;
  asleep: (asleep: boolean) => void;
  night: (summary: DaySummary) => void;
  snapshot: (t: number, seen: Seen[]) => void;
  joined: (p: PublicPlayer) => void;
  left: (id: string) => void;
  chat: (line: ChatLine) => void;
};
