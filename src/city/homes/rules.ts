/**
 * A home and what is done to it: the things bought for it, the state of the
 * room itself, the dust. Pure functions, for the browser and the game server
 * alike.
 */

export type ThingId =
  | "jar"
  | "lamps"
  | "brazier"
  | "rug"
  | "shrine"
  | "table"
  | "bed"
  | "mill";

export type Thing = {
  id: ThingId;
  name: string;
  latin: string;
  price: number;
  does: string;
  /** How much more comfortable it makes the place, 0..1. */
  ease: number;
};

/** What a Roman household of some means would have, cheapest first. */
export const THINGS: Thing[] = [
  {
    id: "lamps",
    name: "Oil lamps",
    latin: "lucernae",
    price: 10,
    does: "Light on a bronze stand, after dark",
    ease: 0.06,
  },
  {
    id: "jar",
    name: "Water jar and basin",
    latin: "dolium",
    price: 12,
    does: "Water in the house, not only at the fountain",
    ease: 0.06,
  },
  {
    id: "brazier",
    name: "Bronze brazier",
    latin: "foculus",
    price: 15,
    does: "Hot meals: food at your table goes a third further",
    ease: 0.06,
  },
  {
    id: "rug",
    name: "Woven rug",
    latin: "tapete",
    price: 18,
    does: "Warm underfoot",
    ease: 0.08,
  },
  {
    id: "shrine",
    name: "Household shrine",
    latin: "lararium",
    price: 22,
    does: "The spirits of the house, kept as your grandparents kept them",
    ease: 0.08,
  },
  {
    id: "table",
    name: "Table and dining couch",
    latin: "triclinium",
    price: 28,
    does: "Dine lying down: a meal rests you too",
    ease: 0.08,
  },
  {
    id: "bed",
    name: "Bed with a wool mattress",
    latin: "lectus",
    price: 35,
    does: "In bed by day, you rest twice as fast as on straw",
    ease: 0.1,
  },
  {
    id: "mill",
    name: "Hand mill",
    latin: "mola",
    price: 45,
    does: "A loaf of your own every morning",
    ease: 0.03,
  },
];
export const THING = Object.fromEntries(THINGS.map((t) => [t.id, t])) as Record<
  ThingId,
  Thing
>;

/** The room itself: each step up from the one before. */
export const ROOMS: { name: string; does: string; price: number }[] = [
  { name: "A bare room", does: "Beaten earth and rough plaster", price: 0 },
  {
    name: "A painted room",
    does: "A board floor, and walls in red and ochre",
    price: 50,
  },
  {
    name: "A room with mosaics",
    does: "Black and white mosaic, garden frescoes, a panelled ceiling",
    price: 140,
  },
  {
    name: "A marble hall",
    does: "Coloured marble, pilasters and gilding, like a senator's",
    price: 320,
  },
];
const ROOM_EASE = [0, 0.14, 0.28, 0.45];

export type Home = {
  /** Which of ROOMS it is. */
  level: number;
  things: ThingId[];
  /** Dirty patches of the floor, a bit for each (plan.ts DUST). */
  dust: number;
};
export const PATCHES = 5;
const ALL_DUST = (1 << PATCHES) - 1;

/** As it is found on the first day: nobody has swept it for a while. */
export const FIRST_HOME: Home = { level: 0, things: [], dust: 0b10110 };

export const owns = (h: Home, id: ThingId) => h.things.includes(id);
export const dirt = (h: Home) => {
  let n = 0;
  for (let i = 0; i < PATCHES; i++) n += (h.dust >> i) & 1;
  return n;
};

/** How comfortable it is, 0..1: the room, what is in it, and how clean. */
export function ease(h: Home) {
  const things = h.things.reduce((sum, id) => sum + THING[id].ease, 0);
  return Math.min(1, Math.max(0, ROOM_EASE[h.level] + things - 0.05 * dirt(h)));
}

type Deal =
  | { ok: true; home: Home; cost: number }
  | { ok: false; reason: string };
const no = (reason: string): Deal => ({ ok: false, reason });

export function furnish(h: Home, purse: number, id: ThingId): Deal {
  const t = Object.hasOwn(THING, id) ? THING[id] : null;
  if (!t) return no("Nobody makes such a thing");
  if (owns(h, id)) return no("You have one already");
  if (purse < t.price) return no(`That costs ${t.price} denarii`);
  return { ok: true, home: { ...h, things: [...h.things, id] }, cost: t.price };
}

export function improve(h: Home, purse: number): Deal {
  const next = ROOMS[h.level + 1];
  if (!next) return no("There is no finer room in Rome");
  if (purse < next.price)
    return no(`The builders want ${next.price} denarii for that`);
  // They leave it clean, too.
  return {
    ok: true,
    home: { ...h, level: h.level + 1, dust: 0 },
    cost: next.price,
  };
}

/** One patch swept; null if there is nothing there. */
export function swept(h: Home, patch: number): Home | null {
  if (!Number.isInteger(patch) || patch < 0 || patch >= PATCHES) return null;
  const bit = 1 << patch;
  return h.dust & bit ? { ...h, dust: h.dust & ~bit } : null;
}

/** A night on: two more patches want sweeping. */
export const dusty = (h: Home, day: number): Home => ({
  ...h,
  dust:
    (h.dust | (1 << ((day * 2) % PATCHES)) | (1 << ((day * 2 + 3) % PATCHES))) &
    ALL_DUST,
});

/** A home as saved, checked. */
export function readHome(raw: unknown): Home {
  const h = raw as Partial<Home> | null;
  if (!h || typeof h !== "object") return FIRST_HOME;
  const level = Number.isInteger(h.level) ? (h.level as number) : 0;
  const things = Array.isArray(h.things) ? h.things : [];
  return {
    level: Math.min(ROOMS.length - 1, Math.max(0, level)),
    things: THINGS.map((t) => t.id).filter((id) => things.includes(id)),
    dust: Number.isInteger(h.dust) ? (h.dust as number) & ALL_DUST : 0,
  };
}
