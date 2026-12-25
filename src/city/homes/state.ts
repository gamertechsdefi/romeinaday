/**
 * Being at home, and at prayer: what the player is doing there. In a life
 * the server keeps the home (life/model.ts); a visitor's is kept on this
 * device, by the same rules, and bought from a visitor's purse.
 */
import { useSyncExternalStore } from "react";
import { crimeNow, heatNow, note, show } from "../crime/state";
import { getLife, lifeActions, useLife } from "../life/store";
import { playNow, setMode } from "../play/state";
import { city, getCity } from "../state/store";
import { FIRST_HOUR } from "../world/sun";
import { type Faith, PRAYER_S } from "./plan";
import {
  dusty,
  FIRST_HOME,
  furnish,
  type Home,
  improve,
  owns,
  ROOMS,
  readHome,
  swept,
  THING,
  type ThingId,
} from "./rules";

const KEY = "roma.home";
/** A visitor finds this much on the table, the first time home. */
const WELCOME = 20;
/** Seconds with the broom on one patch. */
export const SWEEP_S = 1.6;
/** How long a visitor's night takes, ms, and when in it the day turns. */
const NIGHT = { all: 3400, turns: 1500 };

type State = {
  guest: Home;
  /** The list of furnishings is open. */
  panel: boolean;
  /** A visitor asleep. */
  resting: boolean;
};
const NONE: State = { guest: FIRST_HOME, panel: false, resting: false };
let state = NONE;
let read = false;
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function now(): State {
  if (!read && typeof window !== "undefined") {
    read = true;
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) state = { ...state, guest: readHome(JSON.parse(saved)) };
      else {
        keep(FIRST_HOME);
        queueMicrotask(() => show({ purse: crimeNow().purse + WELCOME }));
      }
    } catch {
      // Private mode, or a broken entry: as first found.
    }
  }
  return state;
}
function keep(guest: Home) {
  try {
    localStorage.setItem(KEY, JSON.stringify(guest));
  } catch {
    // Lost with the visit, then.
  }
  set({ guest });
}

const life = () => {
  const { living, life: l } = getLife();
  return living ? l : null;
};
export const homeNow = (): Home => life()?.home ?? now().guest;
export const homely = () => state;
function useHomely<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => pick(now()),
    () => pick(NONE),
  );
}
/** The player's home, whoever keeps it. */
export function useHome(): Home {
  const mine = useLife((s) => (s.living ? (s.life?.home ?? null) : null));
  const guest = useHomely((s) => s.guest);
  return mine ?? guest;
}
export const useHomePanel = () => useHomely((s) => s.panel);
export const useResting = () => useHomely((s) => s.resting);
export function showHome(panel: boolean) {
  if (panel !== state.panel) set({ panel });
}

/* ------------------------------------------------------ in the frame loop */

/** The broom, or the prayer, under way. */
export const AT = {
  patch: -1,
  faith: null as Faith | null,
  /** Seconds since it began. */
  t: 0,
  /** The prayer has been long enough to count. */
  told: false,
};

export function sweep(patch: number) {
  Object.assign(AT, { patch, t: 0 });
  setMode("sweep");
}
export function pray(faith: Faith) {
  Object.assign(AT, { faith, t: 0, told: false });
  setMode("pray");
}
/** A frame of either; any step ends it. */
export function homeStep(dt: number, moving: boolean) {
  const { mode } = playNow();
  if (mode !== "sweep" && mode !== "pray") return;
  if (moving) return setMode(null);
  AT.t += dt;
  if (mode === "sweep" && AT.t >= SWEEP_S) {
    setMode(null);
    if (life()) return void lifeActions.act({ type: "sweep", patch: AT.patch });
    const home = swept(state.guest, AT.patch);
    if (!home) return;
    keep(home);
    if (!home.dust) note("The whole floor is clean");
  }
  if (mode === "pray" && !AT.told && AT.t >= PRAYER_S) {
    AT.told = true;
    if (life()) return void lifeActions.act({ type: "worship" });
    show({ health: Math.min(100, crimeNow().health + 10) });
    note("You feel lighter than when you came in");
  }
}

/* ---------------------------------------------------------- what is done */

export function goToBed() {
  if (life()) return void lifeActions.act({ type: "sleep" });
  if (heatNow() > 0) return note("Lose the watch first");
  if (state.resting) return;
  set({ resting: true });
  setTimeout(() => {
    // Into a life meanwhile: its clock is the server's.
    if (getLife().living) return;
    city.passDays(1);
    city.setHour(FIRST_HOUR);
    show({ health: 100 });
    keep(dusty(state.guest, getCity().economy.day));
  }, NIGHT.turns);
  setTimeout(() => {
    set({ resting: false });
    if (!getLife().living) note("Morning: you are rested and well");
  }, NIGHT.all);
}

/** A visitor's larder is never empty. */
export function dine() {
  if (life()) return void lifeActions.act({ type: "dine" });
  const { guest } = state;
  const { health } = crimeNow();
  if (health >= 100) return note("You eat well. You could not feel better");
  const heals =
    (owns(guest, "brazier") ? 34 : 25) + (owns(guest, "table") ? 8 : 0);
  show({ health: Math.min(100, health + heals) });
  note(
    owns(guest, "brazier")
      ? "Bread and a hot stew at your own table"
      : "Bread, olives and cheese at your own table",
  );
}

/** Buy a thing for the house; or, with none named, have the builders in. */
export function spend(thing: ThingId | null) {
  if (life())
    return void lifeActions.act(
      thing ? { type: "furnish", thing } : { type: "improve" },
    );
  const { purse } = crimeNow();
  const deal = thing
    ? furnish(state.guest, purse, thing)
    : improve(state.guest, purse);
  if (!deal.ok) return note(deal.reason);
  show({ purse: purse - deal.cost });
  keep(deal.home);
  note(`${thing ? THING[thing].name : ROOMS[deal.home.level].name}: yours`);
}

/** Leaving the streets. */
export function leaveHome() {
  AT.patch = -1;
  if (state.panel || state.resting) set({ panel: false, resting: false });
}

if (process.env.NODE_ENV !== "production" && typeof window !== "undefined")
  (window as unknown as { __home: unknown }).__home = {
    now: homeNow,
    AT,
    sweep,
    pray,
    goToBed,
    dine,
    spend,
    showHome,
    give: (n: number) => show({ purse: crimeNow().purse + n }),
  };
