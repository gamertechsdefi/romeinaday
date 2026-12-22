/**
 * The grain supply of Rome, one day at a time, and the markets that follow
 * it. A pure, seeded function: the same day always comes out the same.
 *
 * Ships bring the tax grain of Africa and Egypt to Portus while the sea is
 * open. Barges carry it three days up the Tiber to the warehouses (horrea) of
 * the Emporium. Each day the dole is served first, then the markets. The
 * prefect of the grain supply calls for more ships when the granaries run
 * behind the stock they need to see the city through the winter, when the sea
 * is closed. Oil comes by sea too; wine comes from Italy all year, most of it
 * after the vintage.
 */
import { hashCell, mulberry32 } from "../lib/geo";
import {
  type CityDate,
  coverDays,
  dateOf,
  festivalOn,
  isDayOfRest,
  seaOpen,
} from "./calendar";
import {
  DOLE_RECIPIENTS,
  GOODS,
  type GoodId,
  MODII_PER_PERSON,
  POPULATION,
  RATION_MODII_PER_DAY,
} from "./data";

/** Grain eaten in the city each day, in modii. */
export const DAILY_NEED = POPULATION * MODII_PER_PERSON;
const DOLE_NEED = DOLE_RECIPIENTS * RATION_MODII_PER_DAY;
const TRANSIT_DAYS = 3;
/** What the barge fleet can move up the river in a day, in modii. */
const BARGE_CAPACITY = 320_000;
/** Average cargo of a grain ship, in modii. */
const CARGO = { egypt: 22_000, africa: 13_000 };

/** Days of supply of oil and wine the city's dealers like to hold. */
const OIL_TARGET = 120;
const WINE_TARGET = 90;

export type DayReport = {
  ships: number;
  egypt: number;
  africa: number;
  /** Modii landed at Portus. */
  landed: number;
  /** Modii loaded onto barges for the river. */
  sent: number;
  /** Modii unloaded at the Emporium. */
  delivered: number;
  /** Modii baked for the dole, and sold in the markets. */
  dole: number;
  market: number;
  /** Modii the city went without. */
  shortfall: number;
  storm: boolean;
  festival: string | null;
  games: boolean;
  rest: boolean;
};

export type HistoryPoint = {
  day: number;
  horrea: number;
  target: number;
  wheat: number;
};

export type Economy = {
  day: number;
  date: CityDate;
  /** Modii in the warehouses at Portus, on the river and in the city. */
  portus: number;
  transit: number[];
  horrea: number;
  /** Days of supply in hand. */
  oilDays: number;
  wineDays: number;
  /** The grain stock the prefect aims for today. */
  target: number;
  /** Market price over the Edict's, per good. */
  index: Record<GoodId, number>;
  /** The direction each price last moved: -1, 0 or 1. */
  trend: Record<GoodId, -1 | 0 | 1>;
  today: DayReport;
  history: HistoryPoint[];
  totals: { ships: number; landed: number; dole: number };
};

const HISTORY = 120;

/** Expected sea-openness summed over a year, to size the fleet. */
const SEASON_SUM = (() => {
  let s = 0;
  for (let d = 0; d < 365; d++) s += seaOpen(dateOf(d));
  return s;
})();
/** Ships a day in the open season that bring a year's grain. */
const BASE_SHIPS =
  (DAILY_NEED * 365) /
  (SEASON_SUM * (CARGO.africa * 0.7 + CARGO.egypt * 0.3) * 0.94);

function rngFor(day: number, salt: number) {
  return mulberry32(hashCell(day, salt, 320));
}

function clamp(x: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, x));
}

/** A count around `mean`, spread like arrivals at random. */
function around(mean: number, rng: () => number) {
  if (mean <= 0) return 0;
  const spread = Math.sqrt(mean) * (rng() + rng() + rng() - 1.5) * 1.4;
  return Math.max(0, Math.round(mean + spread));
}

function step(prev: Economy): Economy {
  const day = prev.day + 1;
  const date = dateOf(day);
  const rng = rngFor(day, 11);
  const sea = seaOpen(date);
  const festival = festivalOn(date);
  const rest = isDayOfRest(date);

  // Ships: fewer in the shoulder seasons, none when the sea is closed.
  const storm = sea > 0 && rng() < (sea < 1 ? 0.12 : 0.04);
  const target = DAILY_NEED * coverDays(date);
  const inHand =
    prev.horrea + prev.portus + prev.transit.reduce((a, b) => a + b);
  const push = clamp(1 + (0.8 * (target - inHand)) / target, 0.4, 1.8);
  const ships = around(BASE_SHIPS * sea * push * (storm ? 0.15 : 1), rng);
  // The Alexandrian fleet comes in summer, in convoy.
  const summer = date.month >= 6 && date.month <= 9;
  let egypt = 0;
  let landed = 0;
  for (let i = 0; i < ships; i++) {
    const fromEgypt = rng() < (summer ? 0.45 : 0.18);
    if (fromEgypt) egypt++;
    const cargo = fromEgypt ? CARGO.egypt : CARGO.africa;
    landed += Math.round(cargo * (0.8 + rng() * 0.4));
  }

  // Portus to the Emporium: three days by barge, towed against the stream.
  let portus = prev.portus + landed;
  const sent = Math.min(portus, BARGE_CAPACITY * (rest ? 0.4 : 1));
  portus -= sent;
  const [delivered, ...rest3] = prev.transit;
  const transit = [...rest3, sent];
  let horrea = prev.horrea + delivered;

  // The dole is served first; the markets take what is left.
  const dole = Math.min(horrea, DOLE_NEED);
  horrea -= dole;
  const market = Math.min(horrea, DAILY_NEED - DOLE_NEED);
  horrea -= market;
  const shortfall = DAILY_NEED - dole - market;

  // Oil by sea, wine from Italy (the new vintage arrives in the autumn).
  const oilIn =
    ((sea * 365) / SEASON_SUM) *
    (0.7 + rng() * 0.6) *
    (OIL_TARGET / prev.oilDays) ** 0.5;
  const vintage = date.month === 10 || date.month === 11 ? 2.4 : 0.75;
  const wineIn =
    vintage * (0.8 + rng() * 0.4) * (WINE_TARGET / prev.wineDays) ** 0.3;
  const oilDays = Math.max(3, prev.oilDays + oilIn - 1);
  const wineDays = Math.max(3, prev.wineDays + wineIn - 1);

  // Prices: scarcity against the stock wanted, eased day to day.
  const pressure = {
    grain: clamp(((horrea + portus + sent * 2) / target) ** -0.45, 0.75, 4),
    oil: clamp((oilDays / OIL_TARGET) ** -0.4, 0.8, 3),
    wine: clamp((wineDays / WINE_TARGET) ** -0.35, 0.8, 3),
  };
  const index = { ...prev.index };
  const trend = { ...prev.trend };
  for (const g of GOODS) {
    const noise = 1 + (rng() - 0.5) * 0.03;
    const want = (g.follows ? pressure[g.follows] : 1) * noise;
    const next = prev.index[g.id] * 0.75 + want * 0.25;
    const moved = next / prev.index[g.id] - 1;
    trend[g.id] = moved > 0.004 ? 1 : moved < -0.004 ? -1 : 0;
    index[g.id] = next;
  }

  const history = [
    ...prev.history,
    { day, horrea, target, wheat: 100 * index.wheat },
  ].slice(-HISTORY);

  return {
    day,
    date,
    portus,
    transit,
    horrea,
    oilDays,
    wineDays,
    target,
    index,
    trend,
    history,
    today: {
      ships,
      egypt,
      africa: ships - egypt,
      landed,
      sent,
      delivered,
      dole,
      market,
      shortfall,
      storm,
      festival: festival?.name ?? null,
      games: festival?.games ?? false,
      rest,
    },
    totals: {
      ships: prev.totals.ships + ships,
      landed: prev.totals.landed + landed,
      dole: prev.totals.dole + dole,
    },
  };
}

export function advance(e: Economy, days = 1) {
  let s = e;
  for (let i = 0; i < days; i++) s = step(s);
  return s;
}

const flat = Object.fromEntries(GOODS.map((g) => [g.id, 1])) as Record<
  GoodId,
  number
>;
const still = Object.fromEntries(GOODS.map((g) => [g.id, 0])) as Record<
  GoodId,
  0
>;

/**
 * The city on 21 April AD 320. Run a year from a rough guess, so the stocks,
 * prices and recent history are those of a year that has already happened.
 */
export function startingEconomy(): Economy {
  const seed: Economy = {
    day: -366,
    date: dateOf(-366),
    portus: 0,
    transit: Array(TRANSIT_DAYS).fill(DAILY_NEED),
    horrea: DAILY_NEED * 30,
    oilDays: OIL_TARGET,
    wineDays: WINE_TARGET,
    target: DAILY_NEED * 30,
    index: flat,
    trend: still,
    history: [],
    today: {
      ships: 0,
      egypt: 0,
      africa: 0,
      landed: 0,
      sent: 0,
      delivered: 0,
      dole: 0,
      market: 0,
      shortfall: 0,
      storm: false,
      festival: null,
      games: false,
      rest: false,
    },
    totals: { ships: 0, landed: 0, dole: 0 },
  };
  const e = advance(seed, 366);
  // Totals count from the day the visit begins.
  return { ...e, totals: { ships: 0, landed: 0, dole: 0 } };
}
