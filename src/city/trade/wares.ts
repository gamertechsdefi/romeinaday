/**
 * The city's trade: what is sold at its stalls and shops, and for how much.
 * Every market has its own prices. What comes in by river is cheap at the
 * Emporium, what is made in the workshops of the Subura is cheap there, and
 * what is driven in from the farms is cheap by the cattle market; carried
 * across the city, it is worth more. Prices move with the day, and with the
 * grain, oil and wine in the warehouses (economy/simulate.ts). Pure
 * functions, for the browser and the game server alike.
 */
import type { GoodId } from "../economy/data";
import { hashCell } from "../lib/geo";

export type WareId =
  | "figs"
  | "honey"
  | "cheese"
  | "sausage"
  | "wine"
  | "oil"
  | "pepper"
  | "pots"
  | "lamps"
  | "cloth"
  | "sandals"
  | "glass"
  | "tools";

export type Ware = {
  name: string;
  latin: string;
  /** Denarii, in an ordinary market on an ordinary day. */
  base: number;
  /** What moves its price (economy/data.ts). */
  follows?: GoodId;
  /** To eat or drink: how much it feeds, and how much it rests. */
  feeds?: number;
  rests?: number;
};

export const WARES: Record<WareId, Ware> = {
  figs: { name: "Figs", latin: "fici", base: 5, feeds: 14 },
  honey: {
    name: "Honey",
    latin: "mel",
    base: 14,
    follows: "honey",
    feeds: 10,
    rests: 6,
  },
  cheese: { name: "Cheese", latin: "caseus", base: 8, feeds: 22 },
  sausage: {
    name: "Smoked sausage",
    latin: "lucanica",
    base: 11,
    follows: "pork",
    feeds: 32,
  },
  wine: {
    name: "Jug of wine",
    latin: "vinum",
    base: 9,
    follows: "wine",
    feeds: 4,
    rests: 7,
  },
  oil: { name: "Olive oil", latin: "oleum", base: 13, follows: "oil" },
  pepper: { name: "Pepper", latin: "piper", base: 26 },
  pots: { name: "Red-gloss bowl", latin: "patina", base: 8 },
  lamps: { name: "Clay lamp", latin: "lucerna", base: 6 },
  cloth: { name: "Woollen cloth", latin: "pannus", base: 22 },
  sandals: { name: "Sandals", latin: "soleae", base: 16 },
  glass: { name: "Glass flask", latin: "ampulla", base: 18 },
  tools: { name: "Iron tools", latin: "ferramenta", base: 20 },
};
export const WARE_IDS = Object.keys(WARES) as WareId[];
export const isWare = (x: unknown): x is WareId =>
  typeof x === "string" && Object.hasOwn(WARES, x);

/* ------------------------------------------------------------ who sells */

export type TradeId =
  | "grocer"
  | "butcher"
  | "merchant"
  | "spicer"
  | "potter"
  | "draper"
  | "glazier"
  | "smith"
  | "cook"
  | "barber"
  | "banker";

export type Trade = {
  name: string;
  latin: string;
  /** What they buy and sell; nothing, for those who do something else. */
  deals: WareId[];
  says: string;
};

export const TRADERS: Record<TradeId, Trade> = {
  grocer: {
    name: "The greengrocer",
    latin: "holitor",
    deals: ["figs", "honey"],
    says: "In from the gardens before dawn. Feel the weight of that!",
  },
  butcher: {
    name: "The provisioner",
    latin: "lanius",
    deals: ["sausage", "cheese"],
    says: "Smoked in Lucania, sold in Rome. Try it first, pay after.",
  },
  merchant: {
    name: "The wine and oil merchant",
    latin: "vinarius",
    deals: ["wine", "oil"],
    says: "Every jar stamped where it was filled. No water in it, I swear.",
  },
  spicer: {
    name: "The spice seller",
    latin: "seplasiarius",
    deals: ["pepper", "honey"],
    says: "It crossed two seas and a desert to reach this table.",
  },
  potter: {
    name: "The potter",
    latin: "figulus",
    deals: ["pots", "lamps"],
    says: "Knock on it. Hear that ring? Not a crack in it.",
  },
  draper: {
    name: "The clothier",
    latin: "vestiarius",
    deals: ["cloth", "sandals"],
    says: "Good Gallic wool. It will see out the emperor.",
  },
  glazier: {
    name: "The glass seller",
    latin: "vitrearius",
    deals: ["glass", "lamps"],
    says: "Hold it to the light. And mind your elbows.",
  },
  smith: {
    name: "The ironmonger",
    latin: "ferrarius",
    deals: ["tools", "lamps"],
    says: "Forged behind the shop. You heard us before you saw us.",
  },
  cook: {
    name: "The cook-shop",
    latin: "popina",
    deals: [],
    says: "Chickpeas and pork, hot since sunrise. Eat!",
  },
  barber: {
    name: "The barber",
    latin: "tonsor",
    deals: [],
    says: "Sit, sit. Have you heard about the prefect's wife?",
  },
  banker: {
    name: "The banker",
    latin: "argentarius",
    deals: [],
    says: "Money in a purse is money for thieves. Leave it with me.",
  },
};

/* --------------------------------------------------------- the markets */

export type MarketId =
  | "street"
  | "forum"
  | "subura"
  | "colosseum"
  | "circus"
  | "campus"
  | "emporium"
  | "baths";

export const MARKETS: Record<
  MarketId,
  {
    name: string;
    /** Where it is, in a list. */
    at: string;
    cheap: WareId[];
    why?: string;
  }
> = {
  street: { name: "New Street market", at: "New Street", cheap: [] },
  forum: { name: "Forum market", at: "Forum", cheap: [] },
  subura: {
    name: "Subura workshops",
    at: "Subura",
    cheap: ["cloth", "sandals", "pots", "lamps", "tools"],
    why: "made here",
  },
  colosseum: { name: "Colosseum market", at: "Colosseum", cheap: [] },
  circus: {
    name: "Cattle market, by the Circus",
    at: "Circus",
    cheap: ["cheese", "sausage", "figs", "honey"],
    why: "in from the farms",
  },
  campus: { name: "Campus Martius market", at: "Campus Martius", cheap: [] },
  emporium: {
    name: "Emporium market",
    at: "Emporium",
    cheap: ["wine", "oil", "pepper", "glass"],
    why: "off the boats",
  },
  baths: { name: "Baths of Caracalla market", at: "Caracalla", cheap: [] },
};
export const MARKET_IDS = Object.keys(MARKETS) as MarketId[];

/** A stall or a shop: whose, and in which market. */
export type Stall = {
  market: MarketId;
  trade: TradeId;
  /** On open ground, under its own awning; not built against a house. */
  open: boolean;
};

/* ---------------------------------------------------------- the prices */

/** Where a thing comes from it costs this much of its ordinary price. */
const AT_SOURCE = 0.6;
/** What dealers pay, of what they ask. */
const DEALERS_PAY = 0.8;
/** Each one sold in a day brings this much of the one before. */
const GLUT = 0.95;
/** What one person can carry about with them. */
export const LOAD = 10;

export type Prices = Partial<Record<GoodId, number>>;
export type Goods = Partial<Record<WareId, number>>;

const dice = (a: number, b: number, salt: number) =>
  (hashCell(a, b, salt) % 1000) / 1000;

/** What a thing costs in a market on this day, denarii. */
export function priceAt(
  id: WareId,
  market: MarketId,
  day: number,
  index: Prices = {},
) {
  const w = WARE_IDS.indexOf(id);
  const m = MARKET_IDS.indexOf(market);
  const { base, follows } = WARES[id];
  // Each market has its own taste, and each day its own chances.
  const level = MARKETS[market].cheap.includes(id)
    ? AT_SOURCE
    : 0.92 + 0.36 * dice(w, m, 71);
  const today = 0.9 + 0.2 * dice(w * 16 + m, day, 72);
  const supply = follows ? (index[follows] ?? 1) : 1;
  return Math.max(2, Math.round(base * level * today * supply));
}

/** What a dealer there pays for one, after `sold` of them this day. */
export function paysAt(
  id: WareId,
  market: MarketId,
  day: number,
  index: Prices,
  sold: number,
) {
  const ask = priceAt(id, market, day, index);
  return Math.max(1, Math.floor(ask * DEALERS_PAY * GLUT ** sold));
}

export const heldOf = (g: Goods, id: WareId) => g[id] ?? 0;
export const loadOf = (g: Goods) =>
  WARE_IDS.reduce((n, id) => n + heldOf(g, id), 0);

export function withWare(g: Goods, id: WareId, n: number): Goods {
  const next = { ...g, [id]: heldOf(g, id) + n };
  if (heldOf(next, id) <= 0) delete next[id];
  return next;
}

export type Deal =
  | { ok: true; goods: Goods; sold: Goods; cost: number }
  | { ok: false; reason: string };

/** One thing bought (or sold, with `buys` false) at a stall. */
export function deal(
  at: { stall: Stall; day: number; index: Prices },
  has: { goods: Goods; purse: number; sold: Goods },
  id: WareId,
  buys: boolean,
): Deal {
  const { market, trade } = at.stall;
  if (!TRADERS[trade].deals.includes(id))
    return { ok: false, reason: "They don't deal in that" };
  if (buys) {
    const cost = priceAt(id, market, at.day, at.index);
    if (loadOf(has.goods) >= LOAD)
      return { ok: false, reason: "You can carry no more" };
    if (has.purse < cost)
      return { ok: false, reason: `That is ${cost} denarii` };
    return {
      ok: true,
      goods: withWare(has.goods, id, 1),
      sold: has.sold,
      cost,
    };
  }
  if (heldOf(has.goods, id) < 1) return { ok: false, reason: "You have none" };
  return {
    ok: true,
    goods: withWare(has.goods, id, -1),
    sold: withWare(has.sold, id, 1),
    cost: -paysAt(id, market, at.day, at.index, heldOf(has.sold, id)),
  };
}

/** All of one's goods on another's back, as far as it goes. */
export function loaded(a: Goods, b: Goods) {
  let all = a;
  for (const id of WARE_IDS)
    for (let k = 0; k < heldOf(b, id) && loadOf(all) < LOAD; k++)
      all = withWare(all, id, 1);
  return all;
}

/** Goods as stored, whatever state they are in. */
export function readGoods(raw: unknown): Goods {
  const g = raw as Goods | null | undefined;
  const out: Goods = {};
  for (const id of WARE_IDS) {
    const n = g?.[id];
    if (typeof n === "number" && Number.isSafeInteger(n) && n > 0)
      out[id] = Math.min(n, 999);
  }
  return out;
}

/* ------------------------------------------------- what else there is */

/** A bowl at the cook-shop; a shave, once a day (the Edict's own price). */
export const STEW = { price: 5, feeds: 40, rests: 4 };
export const SHAVE = { price: 2, rests: 10 };

/** A share in a stall: what it costs, how many one can have, and what it
 * brings its partner for a day's trade. */
export const SHARE = 60;
export const SHARES_MOST = 4;
export function takings(stall: string, day: number) {
  let n = 7;
  for (let i = 0; i < stall.length; i++)
    n = (Math.imul(n, 31) + stall.charCodeAt(i)) | 0;
  return 5 + (hashCell(n, day, 73) % 7);
}
/** The banker keeps one denarius in this many, of what is left with him. */
const BANKERS_CUT = 20;
export const bankFee = (n: number) => Math.ceil(n / BANKERS_CUT);
