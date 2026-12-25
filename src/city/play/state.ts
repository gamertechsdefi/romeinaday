/**
 * What the player is playing at, beside the race over the Tiber (swim/): a
 * chariot, a bout, a line in the water, a table of dice, the baths. In a life
 * the server is asked, and pays; a visitor's are kept here by the same rules,
 * as long as the visit lasts.
 */
import { useSyncExternalStore } from "react";
import { fightOf, levelFor, packLog, purseFor } from "../arena/bout";
import { beginDuel, DUEL, duelTime, endDuel } from "../arena/duel";
import { corner, RING, type RingId } from "../arena/ring";
import { bathsDoor, byBaths, inBaths } from "../baths/plan";
import { CAR, carTime } from "../circus/car";
import { atGates, enterRace, followDrive, palmFor } from "../circus/drive";
import { outsideCircus } from "../circus/place";
import { OFF, raceAgainst } from "../circus/race";
import { crimeNow, heatNow, note, show } from "../crime/state";
import { HOUSE, HOUSE_S, type Seat, type Table, throwAll } from "../dice/rules";
import {
  biteIn,
  type Catch,
  FISH,
  FULL,
  HOLDS_S,
  howMany,
  NO_FISH,
  whichFish,
  withFish,
  worth,
} from "../fish/rules";
import { palmLeft, winPays } from "../life/model";
import { getLife, onDrove, onTable, play } from "../life/store";
import { serverNow } from "../net/presence";
import { PLAYER } from "../walk/player";
import { requestWarp } from "../walk/warp";

export type Mode =
  | "drive"
  | "fight"
  | "line"
  | "table"
  /** On New Street (homes/state.ts). */
  | "sweep"
  | "pray"
  | null;
export type Playing = {
  mode: Mode;
  /** In a boat (boat/boat.ts has the rest). */
  afloat: boolean;
  /** Up in the balloon (balloon/flight.ts). */
  aloft: boolean;
  /** How the last race or bout went, until it is put away. */
  drove: { seconds: number; place: number | null; prize: number } | null;
  fought: {
    ring: RingId;
    level: number;
    mine: number;
    his: number;
    foe: string;
    won: boolean;
    /** Null while the server reckons it. */
    prize: number | null;
  } | null;
  /** The fish is on. */
  bite: boolean;
  table: Table | null;
  tavern: string;
};
const NONE: Playing = {
  mode: null,
  afloat: false,
  aloft: false,
  drove: null,
  fought: null,
  bite: false,
  table: null,
  tavern: "",
};
let state = NONE;
const listeners = new Set<() => void>();
function set(patch: Partial<Playing>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export const playNow = () => state;
export function usePlay<T>(pick: (s: Playing) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => pick(state),
    () => pick(NONE),
  );
}
export function setMode(mode: "sweep" | "pray" | null) {
  if (mode !== state.mode) set({ mode });
}
export function setAloft(aloft: boolean) {
  if (aloft !== state.aloft) set({ aloft });
}
export function setAfloat(afloat: boolean) {
  if (afloat !== state.afloat) set({ afloat });
}

/* ------------------------------------------------------------- visitors */

const KEY = "roma.arms";
/** A visitor's: what they have won today, and the fish they have. */
const guest = { palms: 0, wins: 0, fish: NO_FISH as Catch };
function guestArms(): { trained: boolean; won: number } {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return { trained: a?.trained === true, won: Number(a?.won) || 0 };
  } catch {
    return { trained: false, won: 0 };
  }
}
const living = () => {
  const { living: on, life } = getLife();
  return on ? life : null;
};
export const armsNow = () => living()?.arms ?? guestArms();
export const fishNow = () => living()?.fish ?? guest.fish;
const earn = (n: number) => {
  if (n !== 0) show({ purse: Math.max(0, crimeNow().purse + n) });
};

let asking = false;
/** One question at a time; nothing while the watch is after them. */
async function once<T>(run: () => Promise<T>) {
  if (asking) return;
  if (!living() && heatNow() > 0) return note("Lose the watch first");
  asking = true;
  try {
    return await run();
  } finally {
    asking = false;
  }
}

/* -------------------------------------------------------------- chariot */

export const startDrive = () =>
  once(async () => {
    const now = serverNow();
    let e = enterRace(now);
    if (living()) {
      const a = await play({ do: "drive" });
      if (a?.id === undefined || a.mine === undefined || !a.start) return;
      e = { ...e, id: a.id, mine: a.mine, start: a.start };
    }
    CAR.d = atGates();
    CAR.home = 0;
    CAR.entry = e;
    set({ mode: "drive", drove: null, fought: null });
  });

/** Each frame of the drive, with the car in the circus's frame. */
export function driveStep(x: number, z: number) {
  const e = CAR.entry;
  if (!e || CAR.home) return;
  const over = followDrive(e, x, z, serverNow());
  if (over === null) return;
  if (over === "out") {
    note("You are out of the race");
    return leaveDrive();
  }
  CAR.home = over;
  const seconds = over - OFF;
  if (living()) return set({ drove: { seconds, place: null, prize: 0 } });
  const place = palmFor(raceAgainst(e.id, e.mine), over);
  const prize = palmLeft(place, guest.palms);
  guest.palms += prize;
  earn(prize);
  set({ drove: { seconds, place, prize } });
}
onDrove((seconds, place, prize) => {
  set({ drove: { seconds, place, prize } });
});
/** Some way past the line, the grooms take the horses. */
export const driveDone = () => {
  const e = CAR.entry;
  return !!e && CAR.home > 0 && carTime(e) > CAR.home + 9;
};
export function leaveDrive() {
  if (!CAR.entry) return;
  if (!CAR.home && living()) void play({ do: "quit" });
  CAR.entry = null;
  if (state.mode === "drive") set({ mode: null });
  requestWarp(outsideCircus());
}

/* ------------------------------------------------------------- the sand */

export const startFight = (ring: RingId) =>
  once(async () => {
    const arms = armsNow();
    if (ring === "arena" && !arms.trained)
      return note("First train with the gladiators, at the school next door");
    let id = Math.floor(Date.now() / 1000);
    let level = ring === "school" ? 0 : levelFor(arms.won);
    if (living()) {
      const a = await play({ do: "fight", ring });
      if (a?.id === undefined || a.level === undefined) return;
      id = a.id;
      level = a.level;
    } else requestWarp(corner(RING[ring]));
    beginDuel(ring, fightOf(id, level));
    set({ mode: "fight", fought: null, drove: null });
  });

/** Each frame: whether it is over, and what comes of it. */
export function fightOn(x: number, z: number) {
  const { fight, ring, score } = DUEL;
  if (!fight || !ring || state.mode !== "fight") return;
  // Carried off, or walked out of it.
  if (duelTime() > 2 && !RING[ring].on(x, z, -2)) return leaveFight();
  if (!score || score.over === null) return;
  if (state.fought) {
    if (duelTime() > score.over + 7) leaveFight();
    return;
  }
  const { won, mine, his } = score;
  const over = {
    ring,
    level: fight.level,
    mine,
    his,
    foe: fight.foe.name,
    won,
  };
  if (living()) {
    set({ fought: { ...over, prize: null } });
    void play({ do: "fought", log: packLog(DUEL.log) }).then((a) => {
      if (state.fought)
        set({
          fought: {
            ...state.fought,
            won: a?.won ?? false,
            prize: a?.prize ?? 0,
          },
        });
    });
    return;
  }
  const prize = won ? winPays(fight.level, guest.wins) : 0;
  const arms = guestArms();
  if (won) {
    if (fight.level > 0) {
      guest.wins++;
      arms.won++;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...arms, trained: true }));
    } catch {
      // Private mode: trained for this fight only.
    }
  }
  earn(prize);
  set({ fought: { ...over, prize } });
}
export function leaveFight() {
  if (!DUEL.fight) return;
  if (!state.fought && living()) void play({ do: "quit" });
  endDuel();
  if (state.mode === "fight") set({ mode: null });
}
export const nextPurse = () => purseFor(levelFor(armsNow().won));

export function putAway() {
  if (state.drove || state.fought) set({ drove: null, fought: null });
}

/* -------------------------------------------------------------- fishing */

/** The line in the water: where they stand, and when the fish bites, ms. */
export const LINE = { x: 0, z: 0, yaw: 0, bite: 0, since: 0 };
export const cast = (yaw: number) =>
  once(async () => {
    if (howMany(fishNow()) >= FULL)
      return note("Your string is full: sell your fish first");
    let bite = serverNow() + biteIn(Math.random()) * 1000;
    if (living()) {
      const a = await play({ do: "cast" });
      if (!a?.bite) return;
      bite = a.bite;
    }
    Object.assign(LINE, {
      x: PLAYER.x,
      z: PLAYER.z,
      yaw,
      bite,
      since: performance.now(),
    });
    set({ mode: "line", bite: false });
  });
/** Each frame with a line out. */
export function lineStep(x: number, z: number) {
  if (state.mode !== "line") return;
  if (Math.hypot(x - LINE.x, z - LINE.z) > 1.2) return reelIn();
  const on = serverNow() - LINE.bite;
  if (on >= 0 !== state.bite) set({ bite: on >= 0 });
  if (on > HOLDS_S * 1000) {
    note("It got away");
    reelIn();
  }
}
export function reelIn() {
  if (state.mode !== "line") return;
  if (living()) void play({ do: "quit" });
  set({ mode: null, bite: false });
}
export async function pull() {
  if (state.mode !== "line") return;
  if (!state.bite) {
    note("Too soon: wait for the float to go under");
    return reelIn();
  }
  set({ mode: null, bite: false });
  let fish: number | null = whichFish(Math.random());
  if (living()) fish = (await play({ do: "pull" }))?.fish ?? null;
  else guest.fish = withFish(guest.fish, fish);
  if (fish === null) return note("It got away");
  const n = howMany(fishNow());
  note(
    `A ${FISH[fish].name}! ${n === 1 ? "One fish" : `${n} fish`} on your string`,
  );
}
/** A visitor at the fishmonger's. */
export function sellGuestFish() {
  const n = howMany(guest.fish);
  if (!n) return note("You have no fish to sell");
  const sum = worth(guest.fish);
  guest.fish = NO_FISH;
  earn(sum);
  note(`Fresh from the Tiber: sold for ${sum} denarii`);
}

/* ----------------------------------------------------------------- dice */

const EMPTY: Table = { seats: [], at: 0, last: null };
export const sitAtTable = (tavern: string) =>
  once(async () => {
    if (living() && !(await play({ do: "table", sit: true }))) return;
    set({
      mode: "table",
      tavern,
      table: living() ? (state.table ?? EMPTY) : EMPTY,
    });
  });
export function leaveTable() {
  if (state.mode !== "table") return;
  clearTimeout(thrown);
  if (living()) void play({ do: "table", sit: false });
  set({ mode: null, table: null });
}
onTable((table) => set({ table }));

let thrown: ReturnType<typeof setTimeout> | undefined;
export function stake(amount: number) {
  if (living()) return void play({ do: "stake", amount });
  if (state.table?.at) return;
  if (crimeNow().purse < amount) return note("You don't have that much on you");
  const me: Seat = { id: "me", name: "You", stake: amount };
  set({
    table: {
      seats: [me],
      at: serverNow() + HOUSE_S * 1000,
      last: state.table?.last ?? null,
    },
  });
  clearTimeout(thrown);
  thrown = setTimeout(() => {
    const seats = [me, { id: "house", name: HOUSE, stake: amount }];
    const done = throwAll(seats, Math.random);
    earn(done.thrown[0].won);
    set({ table: { seats: [], at: 0, last: { at: serverNow(), ...done } } });
  }, HOUSE_S * 1000);
}

/* ---------------------------------------------------------------- baths */

/** Set while the halls are drawn, and can be stood in. */
export const HALLS = { ready: false };
let street = { x: 0, z: 0, yaw: 0 };
export const throughDoor = () =>
  once(async () => {
    if (living()) return void (await play({ do: "baths" }));
    if (inBaths(PLAYER.x, PLAYER.z))
      return requestWarp({ ...street, yaw: street.yaw + Math.PI });
    const b = byBaths(PLAYER.x, PLAYER.z);
    if (!b) return;
    street = { x: PLAYER.x, z: PLAYER.z, yaw: PLAYER.yaw };
    requestWarp(bathsDoor(b));
  });

/** Out of everything, as when leaving the streets. */
export function stopPlaying() {
  clearTimeout(thrown);
  CAR.entry = null;
  endDuel();
  set(NONE);
}

if (process.env.NODE_ENV !== "production" && typeof window !== "undefined")
  (window as unknown as { __play: unknown }).__play = {
    now: playNow,
    CAR,
    DUEL,
    LINE,
    startDrive,
    startFight,
    cast,
    pull,
    stake,
    sitAtTable,
    throughDoor,
    guest,
  };
