/**
 * The life being lived, as the game server tells it. The server holds the
 * life and applies the rules; this mirrors it for the HUD, sends what the
 * player asks to do, and puts the player where the server says.
 */
import { useSyncExternalStore } from "react";
import { floorHint } from "../artifact/plan";
import type { MoveId, Stance } from "../crime/moves";
import {
  beaten,
  died,
  downed,
  forgetCrime,
  handIn,
  hitThem,
  note,
  setHealth,
  thief,
  toCells,
} from "../crime/state";
import type { Table } from "../dice/rules";
import { homeStart } from "../homes/plan";
import {
  blow,
  farPlayers,
  introduce,
  nearPlayers,
  resetPresence,
  said,
  serverNow,
  setServerOffset,
  setWatching,
  stance,
} from "../net/presence";
import {
  type Ask,
  type Brawl,
  type ChatLine,
  type Entered,
  FLAG,
  type Move,
  type Told,
} from "../net/protocol";
import {
  dropToken,
  gameServer,
  gameSocket,
  keepToken,
  readToken,
} from "../net/socket";
import { city, getCity, subscribeCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { type WorldTime, worldTime } from "./clock";
import type { Action, Character, DaySummary, Life, TravelMode } from "./model";

export type Toast = {
  id: number;
  text: string;
  amount?: number;
  bad?: boolean;
};

export type LifeState = {
  /** The connection: not tried yet, trying, connected, or lost. */
  status: "idle" | "connecting" | "online" | "offline";
  life: Life | null;
  /** Living it now: in the streets, in an instance of the city. */
  living: boolean;
  /** The new-life form is open. */
  creating: boolean;
  toasts: Toast[];
  /** Last night's reckoning, shown until dismissed. */
  summary: DaySummary | null;
  /** The travel panel is open. */
  travelling: boolean;
  /** The strongbox at home is open. */
  boxOpen: boolean;
  /** Somewhere the walker should put the player (a journey's end, home at dawn). */
  teleport: { x: number; z: number; yaw: number; y?: number } | null;
  /** In bed until dawn. */
  asleep: boolean;
  instance: Entered["instance"] | null;
  chat: ChatLine[];
  /** The name signed in with; null for a guest. */
  username: string | null;
  /** The account form: to save a guest's life, to sign in, or shut. */
  account: "save" | "signIn" | null;
  /** The account is being played in another browser, which took over. */
  replaced: boolean;
};

let state: LifeState = {
  status: "idle",
  life: null,
  living: false,
  creating: false,
  toasts: [],
  summary: null,
  travelling: false,
  boxOpen: false,
  teleport: null,
  asleep: false,
  instance: null,
  chat: [],
  username: null,
  account: null,
  replaced: false,
};
const SERVER: LifeState = state;
const listeners = new Set<() => void>();
let toastId = 0;
/** The world's clock, from the server. */
let epoch = 0;

function set(patch: Partial<LifeState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function getLife() {
  return state;
}

export function subscribeLife(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useLife<T>(select: (s: LifeState) => T): T {
  return useSyncExternalStore(
    subscribeLife,
    () => select(state),
    () => select(SERVER),
  );
}

/** The shared world's day and hour now, or null before the server has said. */
export function worldNow(): WorldTime | null {
  return epoch ? worldTime(serverNow(), epoch) : null;
}

function toast(text: string, amount?: number, bad = false) {
  const t = { id: ++toastId, text, amount, bad };
  set({ toasts: [...state.toasts, t].slice(-4) });
  setTimeout(() => {
    set({ toasts: state.toasts.filter((x) => x.id !== t.id) });
  }, 3600);
}

/** Told when the server has timed this player home in the swimming race. */
type RaceOver = (seconds: number, place: number, prize: number) => void;
const raceOver = new Set<RaceOver>();
export function onRaceOver(l: RaceOver) {
  raceOver.add(l);
}

/** The same for the chariots; and for the dice on the table. */
let droveIt: RaceOver = () => {};
export function onDrove(l: RaceOver) {
  droveIt = l;
}
let tableNow: (t: Table) => void = () => {};
export function onTable(l: (t: Table) => void) {
  tableNow = l;
}

/** Ask to play at something (server/play.ts); null if it may not be. */
export function play(ask: Ask) {
  return new Promise<Told | null>((resolve) => {
    if (!state.living || state.asleep || state.status !== "online")
      return resolve(null);
    gameSocket().emit("play", ask, (a) => {
      if (!a.ok) toast(a.reason, undefined, true);
      resolve(a.ok ? a.data : null);
    });
  });
}

/** Into the next heat of the race, if the server allows it. */
export function joinRace() {
  type Heat = { heat: number; start: number; lane: number };
  return new Promise<Heat | null>((resolve) => {
    if (state.status !== "online") return resolve(null);
    gameSocket().emit("swim", (a) => {
      if (!a.ok) toast(a.reason, undefined, true);
      resolve(a.ok ? a.data : null);
    });
  });
}

let wired = false;

/** Open the connection (once), and say hello whenever it (re)connects. */
function connect() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  if (!gameServer()) {
    set({ status: "offline" });
    return;
  }
  const s = gameSocket();
  set({ status: "connecting" });

  s.on("connect", () => {
    s.emit("hello", readToken(), (w) => {
      keepToken(w.token);
      epoch = w.epoch;
      setServerOffset(w.now - Date.now());
      set({
        status: "online",
        life: w.life,
        username: w.username,
        replaced: false,
      });
      // Back after a drop, in the middle of a life: go straight back in.
      if (state.living && w.life) enter();
    });
  });
  s.on("replaced", () => set({ replaced: true }));
  s.on("disconnect", (why) => {
    set({ status: "offline" });
    if (state.replaced) return;
    // Let go by the server, Socket.IO leaves trying again to us.
    if (why === "io server disconnect") setTimeout(() => s.connect(), 3000);
    if (state.living)
      toast("The city is out of reach: reconnecting…", undefined, true);
  });
  s.io.on("reconnect_attempt", () => {
    if (state.status !== "online") set({ status: "connecting" });
  });
  s.on("connect_error", () => set({ status: "offline" }));

  s.on("life", (life) => set({ life }));
  s.on("needs", (hunger, energy) => {
    if (state.life) set({ life: { ...state.life, hunger, energy } });
  });
  s.on("events", (events) => {
    for (const e of events) toast(e.text, e.amount, e.bad);
  });
  s.on("teleport", (at) => set({ teleport: at, boxOpen: false }));
  s.on("cells", toCells);
  s.on("downed", downed);
  s.on("beaten", beaten);
  s.on("hand", handIn);
  s.on("thief", thief);
  s.on("health", setHealth);
  s.on("died", died);
  s.on("blow", blow);
  s.on("stance", stance);
  s.on("swam", (...how) => {
    for (const l of raceOver) l(...how);
  });
  s.on("drove", (...how) => droveIt(...how));
  s.on("table", (t) => tableNow(t));
  s.on("asleep", (asleep) => set({ asleep }));
  s.on("night", (summary) => set({ summary, asleep: false }));
  s.on("who", introduce);
  s.on("near", nearPlayers);
  s.on("far", farPlayers);
  s.on("population", (players) => {
    if (state.instance) set({ instance: { ...state.instance, players } });
  });
  s.on("watching", setWatching);
  s.on("chat", (line) => {
    said(line.from, line.text);
    set({ chat: [...state.chat, line].slice(-40) });
  });
}

/** Say hello afresh, as whoever the kept token says. */
function reintroduce() {
  set({ living: false, life: null, username: null, status: "connecting" });
  gameSocket().disconnect().connect();
}

/** What an account request comes back with: what went wrong, or nothing. */
type Outcome = { problem: string } | { recovery: string | null };

/** Ask the server, giving up if it does not answer. */
function ask<T>(
  send: (
    reply: (a: { ok: true; data: T } | { ok: false; reason: string }) => void,
  ) => void,
  done: (data: T) => string | null,
): Promise<Outcome> {
  return new Promise((resolve) => {
    const late = setTimeout(
      () => resolve({ problem: "The city is out of reach: try again" }),
      12_000,
    );
    send((a) => {
      clearTimeout(late);
      resolve(a.ok ? { recovery: done(a.data) } : { problem: a.reason });
    });
  });
}

/** Into an instance of the city, where the life was left. */
function enter() {
  gameSocket().emit("enter", (a) => {
    if (!a.ok) {
      toast(a.reason, undefined, true);
      return;
    }
    const d = a.data;
    resetPresence();
    forgetCrime();
    const w = worldNow();
    if (w) {
      city.setDay(w.day);
      city.setHour(w.hour);
    }
    city.runDay(false);
    city.showLanding(false);
    const first = !state.living;
    // Already in the streets (the landing's museum, or a reconnect): the
    // walker moves the player there; toggling the walk off would leave the
    // instance just joined (see below).
    const onFoot = getCity().walking;
    PLAYER.x = d.life.at.x;
    PLAYER.z = d.life.at.z;
    PLAYER.yaw = d.life.at.yaw;
    PLAYER.standFrom = floorHint(d.life.at.x, d.life.at.z) ?? null;
    PLAYER.placed = true;
    set({
      life: d.life,
      living: true,
      instance: d.instance,
      chat: d.chat,
      summary: d.summary ?? state.summary,
      asleep: false,
      // Already walking: back where the server has the player.
      teleport: onFoot
        ? { ...d.life.at, y: floorHint(d.life.at.x, d.life.at.z) }
        : null,
    });
    if (first && !onFoot) city.walk(true);
  });
}

/** Leaving the streets leaves the instance; the server keeps the life. */
subscribeCity(() => {
  if (state.living && !getCity().walking) {
    gameSocket().emit("leave");
    resetPresence();
    forgetCrime();
    set({
      living: false,
      summary: null,
      teleport: null,
      travelling: false,
      asleep: false,
      instance: null,
    });
  }
});

export const lifeActions = {
  /** Reach the server (the menu calls this, to know whether there is a life). */
  connect,

  /** Open the account form, or shut it. */
  showAccount(form: LifeState["account"]) {
    set({ account: form });
  },

  /** A guest takes a name and password, to come back from anywhere. */
  register(username: string, password: string) {
    return ask<{ username: string; recovery: string }>(
      (reply) => gameSocket().emit("register", username, password, reply),
      (d) => {
        set({ username: d.username });
        return d.recovery;
      },
    );
  },

  signIn(username: string, password: string) {
    return ask<{ token: string }>(
      (reply) => gameSocket().emit("login", username, password, reply),
      (d) => {
        keepToken(d.token);
        reintroduce();
        return null;
      },
    );
  },

  /** A forgotten password, replaced for a recovery code. */
  recover(username: string, code: string, password: string) {
    return ask<{ token: string; recovery: string }>(
      (reply) => gameSocket().emit("recover", username, code, password, reply),
      (d) => {
        keepToken(d.token);
        reintroduce();
        return d.recovery;
      },
    );
  },

  signOut() {
    gameSocket().emit("logout", (a) => {
      if (!a.ok) return;
      dropToken();
      reintroduce();
    });
  },

  /** Take the life back from the other browser. */
  playHere() {
    set({ replaced: false, status: "connecting" });
    gameSocket().connect();
  },

  /** Open or close the form for a new life. */
  create(open: boolean) {
    set({ creating: open });
  },

  /** Arrive in Rome: the server makes the life, at the Emporium. */
  begin(character: Character) {
    gameSocket().emit("create", character, (a) => {
      if (!a.ok) {
        toast(a.reason, undefined, true);
        return;
      }
      set({ life: a.data, creating: false, summary: null });
      enter();
    });
  },

  /** Go down into the streets and live it. */
  resume() {
    if (state.life && state.status === "online") enter();
  },

  /** From the streets, a visitor becomes a player: back into the life there
   * is, or to the form for a new one, over the front page. */
  join() {
    if (state.living) return;
    if (state.life) return lifeActions.resume();
    city.showLanding(true);
    if (state.status === "online") set({ creating: true });
  },

  /** Out of the life, which the server keeps, and back to the front page. */
  leave() {
    if (!state.living) return;
    // Off the streets altogether, so that nothing of it is left behind (see
    // subscribeCity above), and on foot at home again.
    city.walk(false);
    const { x, z, yaw, y } = homeStart();
    Object.assign(PLAYER, { x, z, yaw, standFrom: y, placed: true });
    setTimeout(() => {
      city.showLanding(true);
      city.walk(true);
    }, 80);
  },

  /** Give up this life, for good. */
  forget() {
    gameSocket().emit("forget", (a) => {
      if (a.ok) set({ life: null, living: false, summary: null });
    });
  },

  /** Ask to do something; the server's rules decide. */
  act(action: Action) {
    return new Promise<boolean>((resolve) => {
      if (!state.living || state.asleep) return resolve(false);
      gameSocket().emit("act", action, (a) => {
        if (!a.ok) toast(a.reason, undefined, true);
        resolve(a.ok);
      });
    });
  },

  /** A hand in another player's purse; whether the server allows the try. */
  rob(id: string) {
    return new Promise<boolean>((resolve) => {
      if (!state.living || state.asleep) return resolve(false);
      gameSocket().emit("rob", id, (a) => {
        if (!a.ok) toast(a.reason, undefined, true);
        resolve(a.ok);
      });
    });
  },

  /** A blow at another player. */
  strike(id: string, name: string, move: MoveId) {
    if (!state.living || state.asleep) return;
    gameSocket().emit("strike", id, move, (a) => {
      if (a.ok) {
        hitThem(name, a.data.left);
        if (a.data.how === "guarded")
          note("On their guard: kick it down, or strike harder", 1800);
      } else if (a.reason) toast(a.reason, undefined, true);
    });
  },

  /** On guard, off it, or springing aside. */
  stance(how: Stance) {
    if (state.living && !state.asleep) gameSocket().emit("stance", how);
  },

  /** Among the crowd: a blow at a passer-by, one killed, or one of theirs
   * landing. False without a life, where none of it reaches the server. */
  brawl(what: Brawl) {
    if (!state.living) return false;
    if (!state.asleep)
      gameSocket().emit("brawl", what, (a) => {
        if (!a.ok && a.reason) toast(a.reason, undefined, true);
      });
    return true;
  },

  showBox(open: boolean) {
    set({ boxOpen: open && state.living && !state.asleep });
  },

  /** Open or close the travel panel. */
  showTravel(open: boolean) {
    set({ travelling: open && state.living && !state.asleep });
  },

  /** Go to a destination (travel.ts), on foot or by litter. */
  travel(to: string, mode: TravelMode) {
    gameSocket().emit("travel", to, mode, (a) => {
      if (a.ok) set({ travelling: false });
      else toast(a.reason, undefined, true);
    });
  },

  /** Get out of bed before dawn. */
  wake() {
    gameSocket().emit("wake");
  },

  /** Where the player is, for the server and the others (ten times a second). */
  move(m: Move) {
    if (state.living && state.status === "online") gameSocket().emit("move", m);
  },

  say(text: string) {
    const t = text.trim();
    if (t && state.living) gameSocket().emit("chat", t);
  },

  dismissSummary() {
    set({ summary: null });
  },

  /** The walker has put the player there. */
  teleported() {
    set({ teleport: null });
  },
};

/** The flags of a Move, from what the player is doing. */
export function moveFlags(p: {
  airborne: boolean;
  sitting: boolean;
  riding: boolean;
  chased: boolean;
  boat: boolean;
  balloon: boolean;
}) {
  const life = state.life;
  return (
    (life?.carrying ? FLAG.sack : 0) |
    (life?.basket ? FLAG.basket : 0) |
    (p.airborne || p.balloon ? FLAG.airborne : 0) |
    // Both together: in a boat; and all three: in the balloon.
    (p.sitting || p.boat || p.balloon ? FLAG.sitting : 0) |
    (p.riding || p.boat || p.balloon ? FLAG.riding : 0) |
    (p.chased ? FLAG.chased : 0) |
    (state.asleep ? FLAG.asleep : 0)
  );
}

// For tests and debugging in development.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as unknown as { __life: unknown }).__life = {
    get: getLife,
    ...lifeActions,
    world: worldNow,
    places: () => import("./places").then((m) => m.lifePlaces()),
    destinations: () =>
      import("./travel").then((m) =>
        state.life ? m.destinations(state.life) : [],
      ),
    ground: (x: number, z: number) =>
      import("../world/heightfield").then((m) => m.groundAt(x, z)),
  };
}
