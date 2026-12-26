/**
 * The underworld's rules: what a crime brings in, how much the city watch
 * minds, and what being caught costs. Plain data and pure functions, for the
 * browser and the game server alike.
 *
 * What the city watch does goes by the stars: beaten down and jailed, beaten
 * half dead, or killed. Players can kill one another too, and wounds bleed
 * (fx/blood.ts); the dead wake at home with empty hands.
 */

/** "Heat" runs from 0 to 100; each star on the screen is this much. */
export const LEAF = 20;
export const leaves = (heat: number) =>
  heat <= 0 ? 0 : Math.min(5, Math.ceil(heat / LEAF));

export const HEAT = {
  /** A purse lifted without a sound, or with a shout. */
  picked: 4,
  noticed: 10,
  horse: 15,
  robbed: 20,
  /** A blow at anyone else, or at one of the watch. */
  struck: 1,
  watch: 1,
  calm: 5,
} as const;
/** Out of the watch's sight for `calm` seconds, heat goes by so much a
 * second: one killing is forgotten in some twenty seconds, five stars in a
 * minute and a half. In their sight it does not go by at all. */
export const fades = (heat: number) =>
  heat > 60 ? 1.6 : heat > 20 ? 1.3 : 0.6;
/**
 * A killing, of anyone. It is their number that counts, until the watch has
 * lost interest: every two are a star, so one or two make one star, three or
 * four make two, and nine make five.
 */
const KILLING = LEAF / 2;
export function slain(was: { heat: number; kills: number }) {
  const kills = was.kills + 1;
  return { kills, heat: Math.min(100, Math.max(was.heat, kills * KILLING)) };
}
export const hotter = (heat: number, by: number) => Math.min(100, heat + by);

/** Seconds of standing close it takes: a stranger's purse, a player's. */
export const PICK_S = 1.6;
export const ROB_S = 2.6;
/** How close, metres; and how far they may get before the hand comes away. */
export const REACH = 2.2;
export const SLIPS = 3.2;
/** A stranger feels it this often. */
export const NOTICED = 0.35;
/** Strangers' purses bring in no more than this in a day, denarii. */
export const DAILY = 60;

/**
 * Between players: blows. From another player everything they carry is taken,
 * purse and bread, whether by a quick hand or off the fallen. The dead wake at
 * home. What each kind of blow does and how long it takes is in moves.ts.
 */
export const HEALTH = 100;
/** A bare fist's; weapons do more (kit.ts). */
export const BLOW = 14;
/** How near, metres. */
export const BLOW_REACH = 2;
/** Left alone this long, seconds, wounds close at so much a second. */
export const HEAL_AFTER_S = 8;
export const HEALS = 8;
/** Passers-by are not used to it: a blow hurts them so many times more. */
export const STREET_BLOW = 1.6;
/** What a passer-by's blow does; they hit back, but not as hard. */
export const STRANGER_BLOW = 12;
/** The same for a heavy one, and one that lands on a guard: so many times. */
export const TIMES = { hurt: 1, hurtheavy: 1.6, hurtguard: 0.25 } as const;
/** Gone in the middle of a fight, the body stays in the street this long. */
export const LINGER_S = 8;
export const FIGHT_S = 15;
/** Lying in the street before waking at home, seconds. */
export const DOWN_S = 5;
/** Struck first within this long: striking back is no crime, seconds. */
export const FAIR_S = 20;
/** Fed and rested at least this much on waking: enough to work again. */
export const WAKES_WITH = 50;

/** Robbed or killed, they are left in peace this long; and it can happen this
 * many times a day at most. */
export const PEACE_S = 300;
export const ROBBED_MOST = 3;
/** And have this long to catch the thief and take it back. */
export const TAKE_BACK_S = 180;
/** Between one crime and the next, seconds. */
export const REST_S = 5;

/** On top of the loot, which goes back: by the leaf, never a quarter of the rest. */
const FINE = 4;
export function fine(denarii: number, loot: number, heat: number) {
  const back = Math.min(loot, denarii);
  return {
    back,
    fine: Math.min(FINE * leaves(heat), Math.floor((denarii - back) / 4)),
  };
}
/** Each star has a name, and says what the watch will do about it. */
export const RANKS = [
  "",
  "Suspect",
  "Thief",
  "Outlaw",
  "Public enemy",
  "Enemy of Rome",
];
export type Justice = "jail" | "beating" | "death";
/** One or two stars: beaten down, then jailed. Three: beaten to within an
 * inch of their life. Four or five: killed. */
export const justice = (heat: number): Justice =>
  leaves(heat) <= 2 ? "jail" : leaves(heat) === 3 ? "beating" : "death";

/** A watchman's blow, and how many of them can get at someone at once. */
export const WATCH_BLOW = 9;
/** Beaten: left with this much, and this long to get over it, seconds. Only
 * keeping still helps, so much a second, and they live once they reach SAFE. */
export const BEATEN_TO = 10;
export const BLEEDS_S = 15;
export const RECOVERS = 3;
export const SAFE = 30;
/** Knocked down before being carried off to the cells, seconds; and the
 * health they come round with there. */
export const CARRIED_S = 3;
export const COMES_ROUND = 40;

export const cellSeconds = (heat: number) => 10 + 12 * leaves(heat);
