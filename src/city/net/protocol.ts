/**
 * What the browser and the game server say to each other over Socket.IO.
 * Types only (and a few limits both sides keep), shared by both.
 *
 * The server holds every life and applies the rules (life/model.ts) to it;
 * the browser moves its player, sends where it is, asks for actions, and
 * draws what the server tells it: its life, and the other players nearby.
 */
import type { WeaponId } from "../crime/kit";
import type { MoveId, Stance } from "../crime/moves";
import type { Table } from "../dice/rules";
import type {
  Action,
  Character,
  DaySummary,
  Life,
  TravelMode,
} from "../life/model";

/** Moves a second sent by the browser while it is moving; one a second still. */
export const MOVE_RATE = 5;
/** Only this many others, the nearest, are followed and drawn… */
export const NEAR_MOST = 10;
/** …within this many metres, and this many times a second. */
export const SEE_RADIUS = 300;
export const NEAR_RATE = 5;
/** Everyone else is a dot on the map, brought up to date this often. */
export const FAR_EVERY_MS = 30_000;
/** Chat: the longest line, and the fewest milliseconds between lines. */
export const CHAT_MAX = 160;
export const CHAT_GAP = 800;

/** A player as others see them: no account, only a name and a body. */
export type PublicPlayer = {
  /** A short id for this visit, not the account. */
  id: string;
  /** What the packed messages call them (wire.ts). */
  n: number;
  name: string;
  look: Pick<Character, "sex" | "skin" | "face" | "hair" | "hairColor">;
};

/** Bits of a player's flags. */
export const FLAG = {
  sack: 1,
  basket: 2,
  airborne: 4,
  sitting: 8,
  asleep: 16,
  /** Mounted; together with sitting: in a boat; and with airborne as well: in
   * the balloon. */
  riding: 32,
  /** The watch has them in sight: the browser says so. */
  chased: 64,
  /** Wanted by the watch: only the server sets it. */
  wanted: 128,
};

export type Move = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  flags: number;
};

/** A blow at a passer-by, the one that kills, or one of theirs landing; one of
 * the watch's landing, a blow at a watchman, or the one that fells him. Of
 * those landing on the player there are heavy ones, and some they guarded. */
export type Brawl =
  | "hit"
  | "kill"
  | "hurt"
  | "hurtheavy"
  | "hurtguard"
  | "watch"
  | "watchguard"
  | "guard"
  | "fell"
  /** Ridden down by their horse, and killed by it. */
  | "ram"
  | "ramkill";

/** What became of a blow between players. */
export type BlowEnd = "hit" | "guarded" | "dodged";

/** Something to play at: what the browser asks for… */
export type Ask =
  /** A chariot in the next race of one's own. */
  | { do: "drive" }
  /** Onto the sand: practice, or a real bout; and what was pressed in it. */
  | { do: "fight"; ring: "school" | "arena" }
  | { do: "fought"; log: [number, number][] }
  /** Into the baths by whose wall one stands, or out of them. */
  | { do: "baths" }
  /** Up in the balloon, from beside it; out of it, where it has come down; or
   * back to the museum, wherever it is. */
  | { do: "balloon"; go: "up" | "out" | "back" }
  /** Up to a tavern's table (or away from it), and denarii on it. */
  | { do: "table"; sit: boolean }
  | { do: "stake"; amount: number }
  /** A line in the water, and out again. */
  | { do: "cast" }
  | { do: "pull" }
  /** Out of whatever it was. */
  | { do: "quit" };
/** …and what it is told: only the fields that go with the question. */
export type Told = {
  id?: number;
  mine?: number;
  level?: number;
  /** Server time, ms. */
  start?: number;
  bite?: number;
  won?: boolean;
  prize?: number;
  /** Which fish (fish/rules.ts), or none. */
  fish?: number | null;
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
  /** The name signed in with; null for a guest. */
  username: string | null;
  life: Life | null;
  /** The world's clock: its epoch, and the server's time now (ms). */
  epoch: number;
  now: number;
};

export type Entered = {
  instance: { id: string; name: string; players: number; capacity: number };
  life: Life;
  /** Last night's reckoning, if the player was away over a night. */
  summary: DaySummary | null;
  chat: ChatLine[];
};

export type Ack<T = undefined> =
  | ({ ok: true } & (T extends undefined ? unknown : { data: T }))
  | { ok: false; reason: string };

/** A name to sign in with: 3 to 20 letters, digits or underscores. */
export const USERNAME = /^[a-z0-9_]{3,20}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

export type ClientToServer = {
  hello: (token: string | null, reply: (w: Welcome) => void) => void;
  /** A guest takes a name and password; the recovery code is shown once. */
  register: (
    username: string,
    password: string,
    reply: (a: Ack<{ username: string; recovery: string }>) => void,
  ) => void;
  /** A token for the account: the browser keeps it and says hello again. */
  login: (
    username: string,
    password: string,
    reply: (a: Ack<{ token: string }>) => void,
  ) => void;
  /** A new password for a recovery code; every other browser is signed out. */
  recover: (
    username: string,
    code: string,
    password: string,
    reply: (a: Ack<{ token: string; recovery: string }>) => void,
  ) => void;
  /** This browser forgets the account. */
  logout: (reply: (a: Ack) => void) => void;
  create: (character: Character, reply: (a: Ack<Life>) => void) => void;
  enter: (reply: (a: Ack<Entered>) => void) => void;
  leave: () => void;
  forget: (reply: (a: Ack) => void) => void;
  move: (m: Move) => void;
  act: (action: Action, reply: (a: Ack) => void) => void;
  travel: (to: string, mode: TravelMode, reply: (a: Ack) => void) => void;
  wake: () => void;
  /** A hand in another player's purse; or the money back from a thief. */
  rob: (id: string, reply: (a: Ack) => void) => void;
  /** Into the next heat of the swimming race: taken to a lane at the rope. */
  swim: (
    reply: (a: Ack<{ heat: number; start: number; lane: number }>) => void,
  ) => void;
  play: (ask: Ask, reply: (a: Ack<Told>) => void) => void;
  /** A blow at another player; what health it leaves them. */
  strike: (
    id: string,
    move: MoveId,
    reply: (a: Ack<{ left: number; how: BlowEnd }>) => void,
  ) => void;
  /** On guard, or springing aside: for the others, and for their blows. */
  stance: (how: Stance) => void;
  /** Among passers-by, who are each browser's own. */
  brawl: (what: Brawl, reply: (a: Ack) => void) => void;
  chat: (text: string) => void;
};

/** Something that happened to the player's life, for a toast. */
export type LifeEvent = { text: string; amount?: number; bad?: boolean };

export type ServerToClient = {
  /** The life after a change, without its ledger, which stays here. */
  life: (life: Life) => void;
  events: (events: LifeEvent[]) => void;
  /** Put the player here (a journey's end, home at dawn, or a correction). */
  teleport: (at: { x: number; z: number; yaw: number; y?: number }) => void;
  /** Hunger and rest, every few seconds: cheaper than the whole life. */
  needs: (hunger: number, energy: number) => void;
  asleep: (asleep: boolean) => void;
  /** Caught: in the cells for so many seconds. */
  cells: (seconds: number) => void;
  /** Someone has a hand in this player's purse, for so many seconds yet. */
  hand: (name: string, seconds: number) => void;
  /** Who took this player's money, and how long it can be taken back; or, with
   * 0 seconds, that it no longer can. */
  thief: (id: string, name: string, seconds: number) => void;
  /** This player's health, 0..100, as it changes. */
  health: (left: number) => void;
  /** Killed: by whom, what they took, and seconds until waking at home. */
  died: (by: string, denarii: number, bread: number, seconds: number) => void;
  /** One player near has struck another, leaving them this much health. */
  blow: (
    from: string,
    to: string,
    left: number,
    weapon: WeaponId | null,
    move: MoveId,
    how: BlowEnd,
  ) => void;
  stance: (id: string, how: Stance) => void;
  /** Home in the swimming race: the time, the place, and the prize. */
  swam: (seconds: number, place: number, prize: number) => void;
  /** The same for the chariot race. */
  drove: (seconds: number, place: number, prize: number) => void;
  /** The dice table one is at, whenever it changes. */
  table: (table: Table) => void;
  /** Knocked down by the watch: carried off to the cells after so long. */
  downed: (seconds: number) => void;
  /** Beaten half dead: so long to get over it, by keeping still; 0 when over. */
  beaten: (seconds: number) => void;
  night: (summary: DaySummary) => void;
  /** Players newly near: sent before the first "near" with them in it. */
  who: (players: PublicPlayer[]) => void;
  /** Where the nearest are, and everyone else: packed, see wire.ts. */
  near: (packed: string) => void;
  far: (packed: string) => void;
  /** How many are in this instance of the city. */
  population: (players: number) => void;
  /**
   * In the Colosseum or the Circus no one sees the others, only how many there are, in
   * every instance together; null on coming out again.
   */
  watching: (players: number | null) => void;
  chat: (line: ChatLine) => void;
  /** The account is now being played in another browser. */
  replaced: () => void;
};
