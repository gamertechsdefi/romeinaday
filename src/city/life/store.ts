/**
 * The life being lived, as the game server tells it. The server holds the
 * life and applies the rules; this mirrors it for the HUD, sends what the
 * player asks to do, and puts the player where the server says.
 */
import { useSyncExternalStore } from "react";
import { floorHint } from "../artifact/plan";
import {
  playerJoined,
  playerLeft,
  resetPresence,
  said,
  serverNow,
  setServerOffset,
  snapshot,
} from "../net/presence";
import { type ChatLine, type Entered, FLAG, type Move } from "../net/protocol";
import { gameServer, gameSocket, keepToken, readToken } from "../net/socket";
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
  /** Somewhere the walker should put the player (a journey's end, home at dawn). */
  teleport: { x: number; z: number; yaw: number; y?: number } | null;
  /** In bed until dawn. */
  asleep: boolean;
  instance: Entered["instance"] | null;
  chat: ChatLine[];
};

let state: LifeState = {
  status: "idle",
  life: null,
  living: false,
  creating: false,
  toasts: [],
  summary: null,
  travelling: false,
  teleport: null,
  asleep: false,
  instance: null,
  chat: [],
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
      set({ status: "online", life: w.life });
      // Back after a drop, in the middle of a life: go straight back in.
      if (state.living && w.life) enter();
    });
  });
  s.on("disconnect", () => {
    set({ status: "offline" });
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
  s.on("teleport", (at) => set({ teleport: at }));
  s.on("asleep", (asleep) => set({ asleep }));
  s.on("night", (summary) => set({ summary, asleep: false }));
  s.on("snapshot", (t, seen) => snapshot(t, seen));
  const count = (by: number) => {
    const i = state.instance;
    if (i) set({ instance: { ...i, players: Math.max(1, i.players + by) } });
  };
  s.on("joined", (p) => {
    playerJoined(p);
    count(1);
  });
  s.on("left", (id) => {
    playerLeft(id);
    count(-1);
  });
  s.on("chat", (line) => {
    said(line.from, line.text);
    set({ chat: [...state.chat, line].slice(-40) });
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
    resetPresence(d.roster);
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

  /** Give up this life, for good. */
  forget() {
    gameSocket().emit("forget", (a) => {
      if (a.ok) set({ life: null, living: false, summary: null });
    });
  },

  /** Ask to do something; the server's rules decide. */
  act(action: Action) {
    if (!state.living || state.asleep) return;
    gameSocket().emit("act", action, (a) => {
      if (!a.ok) toast(a.reason, undefined, true);
    });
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
export function moveFlags(p: { airborne: boolean; sitting: boolean }) {
  const life = state.life;
  return (
    (life?.carrying ? FLAG.sack : 0) |
    (life?.basket ? FLAG.basket : 0) |
    (p.airborne ? FLAG.airborne : 0) |
    (p.sitting ? FLAG.sitting : 0) |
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
