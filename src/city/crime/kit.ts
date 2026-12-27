/**
 * What a player carries besides money and bread: weapons, a leather jerkin,
 * bandages. What the armourers sell, for how much, and what each does. Pure
 * functions, for the browser and the game server alike.
 */
import { BLOW } from "./rules";

export type ItemId = "cudgel" | "dagger" | "sword" | "jerkin" | "bandage";
export type WeaponId = "cudgel" | "dagger" | "sword";

export type Item = {
  id: ItemId;
  name: string;
  latin: string;
  /** Denarii; the armourer buys back at half. */
  price: number;
  does: string;
  /** Damage of a blow, for a weapon. */
  blow?: number;
};

export const ITEMS: Record<ItemId, Item> = {
  cudgel: {
    id: "cudgel",
    name: "Cudgel",
    latin: "fustis",
    price: 12,
    does: "Hits harder than a fist",
    blow: 20,
  },
  dagger: {
    id: "dagger",
    name: "Dagger",
    latin: "pugio",
    price: 30,
    does: "Four blows are enough",
    blow: 27,
  },
  sword: {
    id: "sword",
    name: "Sword",
    latin: "spatha",
    price: 75,
    does: "Three blows are enough",
    blow: 36,
  },
  jerkin: {
    id: "jerkin",
    name: "Leather jerkin",
    latin: "subarmalis",
    price: 40,
    does: "Worn: every blow hurts a third less",
  },
  bandage: {
    id: "bandage",
    name: "Bandage",
    latin: "fascia",
    price: 5,
    does: "Gives back 40 health at once",
  },
};
export const WARES = Object.values(ITEMS);
export const isItem = (x: unknown): x is ItemId =>
  typeof x === "string" && Object.hasOwn(ITEMS, x);

export type Bag = Partial<Record<ItemId, number>>;
export type Kit = {
  bag: Bag;
  /** In hand for a fight; null for bare fists. */
  weapon: WeaponId | null;
};
export const EMPTY: Kit = { bag: {}, weapon: null };

export const BANDAGE_HEALS = 40;
const BANDAGES_MOST = 9;
const JERKIN = 2 / 3;

export const has = (bag: Bag, id: ItemId) => bag[id] ?? 0;
export const isWeapon = (id: ItemId): id is WeaponId =>
  ITEMS[id].blow !== undefined;
export const sellsFor = (id: ItemId) => Math.floor(ITEMS[id].price / 2);

/** The same bag with `n` more (or fewer) of something. */
function put(kit: Kit, id: ItemId, n: number): Kit {
  const bag = { ...kit.bag, [id]: has(kit.bag, id) + n };
  if ((bag[id] ?? 0) <= 0) delete bag[id];
  const kept = kit.weapon && has(bag, kit.weapon) > 0 ? kit.weapon : null;
  return { bag, weapon: kept };
}

export const blowOf = (kit: Kit) =>
  kit.weapon ? (ITEMS[kit.weapon].blow ?? BLOW) : BLOW;
/** What a blow of `n` does through what they wear. */
export const softened = (kit: Kit, n: number) =>
  Math.round(n * (has(kit.bag, "jerkin") > 0 ? JERKIN : 1));

type Deal =
  | { ok: true; kit: Kit; cost: number }
  | { ok: false; reason: string };

export function buy(kit: Kit, purse: number, id: ItemId): Deal {
  const item = ITEMS[id];
  const most = id === "bandage" ? BANDAGES_MOST : 1;
  if (has(kit.bag, id) >= most)
    return {
      ok: false,
      reason: most > 1 ? "You can carry no more of those" : "You have one",
    };
  if (purse < item.price)
    return { ok: false, reason: `That is ${item.price} denarii` };
  const next = put(kit, id, 1);
  // A better weapon goes straight into the hand.
  const weapon =
    isWeapon(id) && (item.blow ?? 0) > blowOf(next) ? id : next.weapon;
  return { ok: true, kit: { ...next, weapon }, cost: item.price };
}

export function sell(kit: Kit, id: ItemId): Deal {
  if (has(kit.bag, id) < 1) return { ok: false, reason: "You have none" };
  return { ok: true, kit: put(kit, id, -1), cost: -sellsFor(id) };
}

export function wield(kit: Kit, id: WeaponId | null): Deal {
  if (id !== null && (!isItem(id) || !isWeapon(id) || has(kit.bag, id) < 1))
    return { ok: false, reason: "You have none" };
  return { ok: true, kit: { ...kit, weapon: id }, cost: 0 };
}

export function bindUp(kit: Kit): Deal {
  if (has(kit.bag, "bandage") < 1)
    return { ok: false, reason: "You have no bandages" };
  return { ok: true, kit: put(kit, "bandage", -1), cost: 0 };
}

export const emptyBag = (bag: Bag) => Object.keys(bag).length === 0;

/** Everything in `from` moved into `to`; or only what is in `what`. */
export function hand(from: Kit, to: Kit, what: Bag = from.bag) {
  let a = from;
  let b = to;
  const moved: Bag = {};
  for (const id of Object.keys(what) as ItemId[]) {
    const n = Math.min(has(what, id), has(a.bag, id));
    if (n < 1) continue;
    moved[id] = n;
    a = put(a, id, -n);
    b = put(b, id, n);
  }
  return { from: a, to: b, moved };
}

/** What the watch leaves someone it arrests: everything but the weapons. */
export function disarmed(kit: Kit): Kit {
  const bag = { ...kit.bag };
  for (const id of Object.keys(bag) as ItemId[])
    if (isWeapon(id)) delete bag[id];
  return { bag, weapon: null };
}
export const armed = (kit: Kit) =>
  (Object.keys(kit.bag) as ItemId[]).some(isWeapon);

/** A kit as stored, whatever state it is in. */
export function readKit(raw: unknown): Kit {
  const k = raw as Kit | null | undefined;
  const bag: Bag = {};
  for (const id of Object.keys(ITEMS) as ItemId[]) {
    const n = k?.bag?.[id];
    if (typeof n === "number" && Number.isSafeInteger(n) && n > 0) bag[id] = n;
  }
  const w = k?.weapon ?? null;
  return { bag, weapon: w && has(bag, w) > 0 ? w : null };
}
