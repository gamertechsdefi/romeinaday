/**
 * A life in Rome: the player's character, purse, needs, work and lodging,
 * and the rules that change them. Plain data and pure functions, with no
 * three.js, React or browser in them, so that a game server can hold the same
 * records and run the same rules (and check what a client asks for).
 *
 * Money is in denarii, the unit of account of Diocletian's Edict (AD 301).
 * Every coin in or out is written to the ledger, so a purse can always be
 * accounted for.
 */

import { PAID_WINS, purseFor } from "../arena/bout";
import { ALL, BIT, FRESH, RESTS, type RoomId } from "../baths/plan";
import { BOAT_HIRE } from "../boat/boat";
import { PALMS } from "../circus/drive";
import {
  armed,
  bindUp,
  buy,
  disarmed,
  EMPTY,
  ITEMS,
  type ItemId,
  isItem,
  type Kit,
  readKit,
  sell,
  type WeaponId,
  wield,
} from "../crime/kit";
import { DAILY, HEAT, hotter, NOTICED } from "../crime/rules";
import {
  type Catch,
  FISH,
  FULL,
  howMany,
  NO_FISH,
  readCatch,
  withFish,
  worth,
} from "../fish/rules";
import {
  dusty,
  ease,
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
} from "../homes/rules";
import { PRIZES } from "../swim/race";
import {
  bankFee,
  deal,
  type Goods,
  heldOf,
  isWare,
  type Prices,
  readGoods,
  SHARE,
  SHARES_MOST,
  SHAVE,
  STEW,
  type Stall,
  TRADERS,
  takings,
  WARES,
  type WareId,
  withWare,
} from "../trade/wares";

export const LIFE_VERSION = 1;

export type Sex = "male" | "female";

export type Character = {
  name: string;
  sex: Sex;
  /** 0..5, light to dark (people/agents.ts SKIN_TONES). */
  skin: number;
  /** One of walk/faces.ts; the first, in lives begun before there were more. */
  face?: number;
  hair: string;
  hairColor: string;
  origin: string;
};

export type LedgerEntry = {
  id: number;
  day: number;
  hour: number;
  /** Denarii: + earned, - spent. */
  amount: number;
  what: string;
};

export type Trade = "porter" | "baker";

/** The trades, as the HUD names them. */
export const TRADES: Record<Trade, string> = {
  porter: "Porter at the Emporium",
  baker: "Baker's hand by the Emporium",
};

/** Bread on its way to a customer: where, and what the baker pays for it. */
export type Basket = { to: string; name: string; pay: number };

export type Life = {
  version: typeof LIFE_VERSION;
  character: Character;
  denarii: number;
  /** The latest entries, newest last. */
  ledger: LedgerEntry[];
  /** 0..100: 100 well fed, rested. */
  hunger: number;
  energy: number;
  /** Loaves in the bag. */
  bread: number;
  /** A sack on the shoulder, on its way to the measurers. */
  carrying: boolean;
  /** A basket of loaves on the head, for a customer of the bakery. */
  basket: Basket | null;
  trade: Trade | null;
  /** Their own home on New Street: the room, what is in it, the dust. */
  home: Home;
  /** How well last night there set them up, 0..1: they tire more slowly. */
  eased: number;
  /** A rented room, paid up to (not including) this day. */
  room: { id: string; until: number } | null;
  /** A horse hired from a stable, until nightfall. */
  horse: boolean;
  /** Not hired but taken: it goes back if the watch catches up. */
  horseStolen: boolean;
  /** A skiff hired from a landing, until nightfall. */
  boat: boolean;
  /** Fish on the string, to sell or eat. */
  fish: Catch;
  /** Goods bought in the markets, to sell elsewhere or to eat. */
  goods: Goods;
  /** Stalls they are a partner in, by place: each pays every night. */
  shares: string[];
  /** As a gladiator: passed the school's practice, and fights won. */
  arms: { trained: boolean; won: number };
  /** How much the watch wants them, 0..100 (crime/rules.ts). */
  heat: number;
  /** People killed since the watch last had nothing against them. */
  kills: number;
  /** Stolen denarii still in the purse: theirs once the watch gives up. */
  loot: number;
  /** Denarii in the strongbox in their room: no thief gets at them. */
  box: number;
  /** Weapons and the like, carried (crime/kit.ts). */
  kit: Kit;
  /** Locked up until then, server time, ms; 0 when free. */
  jail: number;
  /** The city's clock, which only runs while this life is lived. */
  day: number;
  hour: number;
  /** Where the player stood when last saved. */
  at: { x: number; z: number; yaw: number };
  today: DayTally;
  totals: { days: number; sacks: number; deliveries: number; earned: number };
  nextEntry: number;
};

export type DayTally = {
  earned: number;
  spent: number;
  sacks: number;
  deliveries: number;
  loaves: number;
  /** Taken by crime. */
  stolen: number;
  /** Prize money from the swimming race. */
  prizes: number;
  /** And from driving in the Circus; fights won in the arena. */
  palms: number;
  wins: number;
  /** Which of the baths' waters they have been in (baths/plan.ts BIT). */
  washed: number;
  /** Where they have prayed: 1 the church, 2 the mosque. */
  prayed: number;
  /** Goods sold to dealers: each is worth less to them than the last. */
  sold: Goods;
  shaved: boolean;
};

const NEW_DAY: DayTally = {
  earned: 0,
  spent: 0,
  sacks: 0,
  deliveries: 0,
  loaves: 0,
  stolen: 0,
  prizes: 0,
  palms: 0,
  wins: 0,
  washed: 0,
  prayed: 0,
  sold: {},
  shaved: false,
};

/* ------------------------------------------------------------ the rules */

/** The porters' guild pays by the sack; about a labourer's day for a day's carrying. */
export const PAY_PER_SACK = 2;
/** The barges are unloaded by daylight. */
export const QUAY_HOURS: [number, number] = [6.5, 17.5];
/** Bakers work from before dawn to midday; the last basket goes out at noon. */
export const BAKERY_HOURS: [number, number] = [6.4, 12];
/** What the baker pays a delivery: a base, and more for a longer walk. */
export const BASKET_BASE = 2;
export const BASKET_PER_METRES = 70;
/** The baker sells to his own hands at half price. */
export const STAFF_DISCOUNT = 0.5;
/** A two-pound loaf, a working man's day's bread in two of them. */
export const LOAF_FOOD = 45;
/** One fish, fried. */
const FISH_FOOD = 25;
/** A room in an insula, a week paid in advance. */
export const RENT_WEEK = 21;
export const RENT_DAYS = 7;
/** A saddle horse for the rest of the day; the stables shut before dusk. */
export const HORSE_HIRE = 4;
export const STABLE_SHUTS = 18;
/** Sleep is for the evening. */
export const BEDTIME = 16;
/** What a newcomer arrives with. */
export const START_DENARII = 30;
export const START_BREAD = 1;
/** Hunger and tiredness per clock hour, and the extra cost of a sack. */
const HUNGER_PER_HOUR = 6;
const TIRE_PER_HOUR = 3.5;
const TIRE_PER_SACK = 1.2;
/** Below this, too weak to run. */
export const FAINT = 15;
/** At a brazier food goes this much further; a couch rests the diner. */
const HOT_MEAL = 4 / 3;
const COUCH_RESTS = 6;
/** The best of homes takes this much off the next day's tiredness. */
const EASED_MOST = 0.35;
const SWEEP_TIRES = 0.4;
/** The day's first prayer in each house of prayer. */
const PRAYER_RESTS = 8;
const LEDGER_KEEP = 80;

/** The price of a loaf at the day's wheat price (1 = the Edict's). */
export function loafPrice(wheatIndex: number) {
  return Math.max(2, Math.round(6 * wheatIndex));
}

/** The place, by id, that is each player's own home. */
export const HOME_ID = "home";
/** Where the player stands, as the rules care: what kind of place. */
export type PlaceKind =
  | "barges"
  | "measurers"
  | "bakery"
  | "customer"
  | "insula"
  | "stable"
  /** Horses tied up in the street. */
  | "rail"
  | "watch"
  | "shop"
  /** Where skiffs are let. */
  | "boats"
  /** Good water to fish. */
  | "fishing"
  | "fishmonger"
  /** A stall or shop in one of the markets. */
  | "stall"
  | "tavern"
  /** The door of their own house: only to find the way there. */
  | "house"
  /** In bed's reach: in their own house, or at a rented room's door. */
  | "home"
  | "church"
  | "mosque";

export type Context = {
  day: number;
  hour: number;
  wheatIndex: number;
  /** The place the player stands at, if any (the server would check this). */
  place: PlaceKind | null;
  /** Which place, by id (which room, which bakery, which customer). */
  placeId?: string;
  /** The bakery that hires hands (places.ts BAKEHOUSE). */
  bakehouse?: string;
  /** Whose stall it is, in which market; and the day's prices. */
  stall?: Stall;
  index?: Prices;
  /** The next basket the baker has ready, if the player asks for one. */
  delivery?: Basket;
  /** In the saddle: work and trade are for people on foot. */
  riding?: boolean;
  /** Two throws of the dice, 0..1, made by whoever holds the life. */
  luck?: [number, number];
  /** For travel: how far, to where, and when the day ends. */
  travel?: { to: string; metres: number; lastHour: number };
};

export type Action =
  | { type: "takeWork"; trade: Trade }
  | { type: "pickUpSack" }
  | { type: "deliverSack" }
  | { type: "buyBread" }
  | { type: "eat" }
  | { type: "takeBasket" }
  | { type: "deliverBasket" }
  | { type: "rentRoom" }
  | { type: "hireHorse" }
  | { type: "stealHorse" }
  /** From under its rider; and an ox cart, from its carter. */
  | { type: "snatchHorse" }
  | { type: "stealCart" }
  | { type: "hireBoat" }
  | { type: "sellFish" }
  | { type: "cookFish" }
  /** `cold`: from someone lying in the street, who does not feel it. */
  | { type: "pickPocket"; cold?: boolean }
  | { type: "caught" }
  /** Denarii into the strongbox at home, or, below zero, out of it. */
  | { type: "strongbox"; amount: number }
  | { type: "buy" | "sell"; item: ItemId }
  | { type: "wield"; item: WeaponId | null }
  | { type: "bandage" }
  /** At a stall: one thing bought, or sold; a bowl of stew, or a shave; a
   * share in it; and denarii left with a banker, or, below zero, back. */
  | { type: "trade"; ware: WareId; buys: boolean }
  | { type: "service" }
  | { type: "invest" }
  | { type: "bank"; amount: number }
  /** Something from the bag, wherever they are. */
  | { type: "taste"; ware: WareId }
  | { type: "sleep" }
  /** At their own table. */
  | { type: "dine" }
  | { type: "sweep"; patch: number }
  | { type: "furnish"; thing: ThingId }
  | { type: "improve" }
  | { type: "worship" }
  | { type: "travel"; mode: TravelMode };

/** Across the city: on foot, or carried in a hired litter. */
export type TravelMode = "foot" | "litter";

/** Something that happened, for the player to read. */
export type Event = {
  text: string;
  /** Denarii in or out, if any. */
  amount?: number;
  /** The day is over: the caller moves the city on (see endDay). */
  endDay?: boolean;
  /** It went badly. */
  bad?: boolean;
  /** The clock moves on by this many hours, and the player arrives `to`. */
  travel?: { hours: number; to: string };
};

export type Result =
  | { ok: true; life: Life; events: Event[] }
  | { ok: false; reason: string };

function fail(reason: string): Result {
  return { ok: false, reason };
}

export function pay(
  life: Life,
  ctx: { day: number; hour: number },
  amount: number,
  what: string,
): Life {
  const entry: LedgerEntry = {
    id: life.nextEntry,
    day: ctx.day,
    hour: Math.round(ctx.hour * 100) / 100,
    amount,
    what,
  };
  return {
    ...life,
    denarii: life.denarii + amount,
    ledger: [...life.ledger, entry].slice(-LEDGER_KEEP),
    nextEntry: life.nextEntry + 1,
    today: {
      ...life.today,
      earned: life.today.earned + Math.max(0, amount),
      spent: life.today.spent + Math.max(0, -amount),
    },
    totals: {
      ...life.totals,
      earned: life.totals.earned + Math.max(0, amount),
    },
  };
}

const clamp = (x: number) => Math.min(100, Math.max(0, x));

/** Whether the bakery has baskets to send out at this hour. */
export function bakeryOpen(hour: number) {
  return hour >= BAKERY_HOURS[0] && hour < BAKERY_HOURS[1];
}

/** What the baker pays for a basket taken `metres` from the shop. */
export function basketPay(metres: number) {
  return BASKET_BASE + Math.round(metres / BASKET_PER_METRES);
}

/** A loaf's price to this life at this place: the baker's hands pay half at his shop. */
export function loafPriceFor(life: Life, ctx: Context) {
  const price = loafPrice(ctx.wheatIndex);
  return life.trade === "baker" && ctx.placeId === ctx.bakehouse
    ? Math.max(1, Math.round(price * STAFF_DISCOUNT))
    : price;
}

/** Walking pace through the streets, metres a second, and how much longer the streets are than the straight line. */
const WALK_MPS = 1.3;
const STREETS = 1.35;
/** Litter bearers go no faster, but the passenger rests. */
const LITTER_MPS = 1.2;
/** A horse at a walk and a trot, through the crowds. */
const RIDE_MPS = 2.8;
/** A litter's hire: a fare, and so much for each stretch of the way. */
export const LITTER_FARE = 2;
export const LITTER_PER_METRES = 400;

/** How long a journey takes, in clock hours, and what it costs. */
export function journey(metres: number, mode: TravelMode, horse = false) {
  const way = metres * STREETS;
  const pace = mode === "litter" ? LITTER_MPS : horse ? RIDE_MPS : WALK_MPS;
  const hours = way / pace / 3600;
  const price =
    mode === "litter" ? LITTER_FARE + Math.round(way / LITTER_PER_METRES) : 0;
  return { hours, price };
}

/** Whether this life has a horse, and its hands free to ride it. */
export function canRide(life: Life) {
  return life.horse && !life.carrying && !life.basket;
}

/** Whether the barges are being unloaded at this hour. */
export function quayOpen(hour: number) {
  return hour >= QUAY_HOURS[0] && hour < QUAY_HOURS[1];
}

/** What can't be done with the watch looking for you, and why. */
const WANTED: Partial<Record<Action["type"], string>> = {
  sleep: "Lose the watch first",
  travel: "Lose the watch first",
  strongbox: "Lose the watch first",
  hireHorse: "No horse for a wanted thief",
  takeWork: "No work for a wanted thief",
  hireBoat: "No boat for a wanted thief",
  trade: "No one trades with a wanted thief",
  service: "No one serves a wanted thief",
  invest: "No one trades with a wanted thief",
  bank: "No banking for a wanted thief",
};

/** Apply one action. Pure: the same life, action and context give the same result. */
export function apply(life: Life, action: Action, ctx: Context): Result {
  if (life.heat > 0 && WANTED[action.type])
    return fail(WANTED[action.type] as string);
  if (
    ctx.riding &&
    action.type !== "travel" &&
    action.type !== "eat" &&
    action.type !== "taste" &&
    action.type !== "bandage" &&
    action.type !== "wield" &&
    action.type !== "caught"
  )
    return fail("Get off your horse first");
  switch (action.type) {
    case "takeWork": {
      if (life.trade === action.trade)
        return fail(
          action.trade === "porter"
            ? "You already work for the guild"
            : "You already work for the baker",
        );
      if (life.carrying || life.basket) return fail("Finish your work first");
      if (action.trade === "porter") {
        if (ctx.place !== "measurers")
          return fail("Ask for work at the measurers' table");
        return {
          ok: true,
          life: { ...life, trade: "porter" },
          events: [
            {
              text: `Hired by the porters: ${PAY_PER_SACK} denarii a sack`,
            },
          ],
        };
      }
      if (ctx.place !== "bakery" || ctx.placeId !== ctx.bakehouse)
        return fail("Ask for work at the baker's by the Emporium");
      return {
        ok: true,
        life: { ...life, trade: "baker" },
        events: [
          {
            text: "Hired by the baker: deliver his bread, mornings",
          },
        ],
      };
    }
    case "takeBasket": {
      if (ctx.place !== "bakery" || ctx.placeId !== ctx.bakehouse)
        return fail("Baskets are at the baker's by the Emporium");
      if (life.trade !== "baker") return fail("Only the baker's hands deliver");
      if (life.basket) return fail("You already carry a basket");
      if (life.carrying) return fail("Not with a sack on your shoulder");
      if (!bakeryOpen(ctx.hour)) return fail("No more baskets until dawn");
      if (!ctx.delivery) return fail("No basket is ready");
      if (life.energy < 5) return fail("Too tired to carry another basket");
      return {
        ok: true,
        life: { ...life, basket: ctx.delivery },
        events: [
          {
            text: `A basket of loaves for ${ctx.delivery.name} (${ctx.delivery.pay} denarii)`,
          },
        ],
      };
    }
    case "deliverBasket": {
      const basket = life.basket;
      if (!basket) return fail("You carry no bread");
      if (ctx.place !== "customer" || ctx.placeId !== basket.to)
        return fail(`The basket is for ${basket.name}`);
      const done = pay(
        { ...life, basket: null },
        ctx,
        basket.pay,
        `Bread delivered to ${basket.name}`,
      );
      return {
        ok: true,
        life: {
          ...done,
          energy: clamp(done.energy - TIRE_PER_SACK),
          today: { ...done.today, deliveries: done.today.deliveries + 1 },
          totals: { ...done.totals, deliveries: done.totals.deliveries + 1 },
        },
        events: [
          { text: `${basket.name} takes the bread`, amount: basket.pay },
        ],
      };
    }
    case "travel": {
      const t = ctx.travel;
      if (!t) return fail("Where to?");
      if (life.carrying) return fail("Hand in the sack first");
      const rides = action.mode === "foot" && canRide(life);
      const { hours, price } = journey(t.metres, action.mode, rides);
      if (ctx.hour + hours >= t.lastHour)
        return fail("Too far to reach before dark");
      if (life.denarii < price)
        return fail(`The bearers want ${price} denarii`);
      const walked = action.mode === "foot";
      const moved: Life = {
        ...life,
        // On top of the hours' own tiredness (see tick): on foot the way
        // tires you as much again; carried, you rest a little; riding, no more.
        energy: clamp(
          life.energy - TIRE_PER_HOUR * hours * (rides ? 0 : walked ? 1 : -1.5),
        ),
      };
      const done =
        price > 0 ? pay(moved, ctx, -price, "A litter across the city") : moved;
      const minutes = Math.max(1, Math.round(hours * 60));
      const time = minutes === 1 ? "a minute" : `${minutes} minutes`;
      return {
        ok: true,
        life: done,
        events: [
          {
            text: rides
              ? `You ride there in ${time}`
              : walked
                ? `You walk there in ${time}`
                : `The litter takes ${time}`,
            amount: price > 0 ? -price : undefined,
            travel: { hours, to: t.to },
          },
        ],
      };
    }
    case "pickUpSack": {
      if (ctx.place !== "barges") return fail("The sacks are on the barges");
      if (life.trade !== "porter")
        return fail("Only the guild's porters unload");
      if (life.carrying) return fail("You already carry a sack");
      if (!quayOpen(ctx.hour)) return fail("No unloading now");
      if (life.energy < 5) return fail("Too tired to lift another sack");
      return {
        ok: true,
        life: { ...life, carrying: true },
        events: [{ text: "A sack of wheat on your shoulder" }],
      };
    }
    case "deliverSack": {
      if (ctx.place !== "measurers")
        return fail("Take the sack to the measurers");
      if (!life.carrying) return fail("You carry nothing");
      const done = pay(
        { ...life, carrying: false },
        ctx,
        PAY_PER_SACK,
        "A sack tallied at the Emporium",
      );
      return {
        ok: true,
        life: {
          ...done,
          energy: clamp(done.energy - TIRE_PER_SACK),
          today: { ...done.today, sacks: done.today.sacks + 1 },
          totals: { ...done.totals, sacks: done.totals.sacks + 1 },
        },
        events: [
          { text: "The measurer tallies your sack", amount: PAY_PER_SACK },
        ],
      };
    }
    case "buyBread": {
      if (ctx.place !== "bakery") return fail("Bread is sold at a bakery");
      const price = loafPriceFor(life, ctx);
      if (life.denarii < price) return fail(`A loaf costs ${price} denarii`);
      const done = pay(life, ctx, -price, "A loaf of bread");
      return {
        ok: true,
        life: {
          ...done,
          bread: done.bread + 1,
          today: { ...done.today, loaves: done.today.loaves + 1 },
        },
        events: [{ text: "A loaf, still warm", amount: -price }],
      };
    }
    case "eat": {
      if (life.bread < 1) return fail("You have no bread");
      if (life.hunger > 90) return fail("You are not hungry");
      return {
        ok: true,
        life: {
          ...life,
          bread: life.bread - 1,
          hunger: clamp(life.hunger + LOAF_FOOD),
        },
        events: [{ text: "You eat a loaf" }],
      };
    }
    case "dine": {
      if (ctx.placeId !== HOME_ID) return fail("Your table is at home");
      if (life.bread < 1) return fail("There is no bread in the house");
      if (life.hunger > 90) return fail("You are not hungry");
      const hot = owns(life.home, "brazier");
      const couch = owns(life.home, "table");
      return {
        ok: true,
        life: {
          ...life,
          bread: life.bread - 1,
          hunger: clamp(life.hunger + LOAF_FOOD * (hot ? HOT_MEAL : 1)),
          energy: clamp(life.energy + (couch ? COUCH_RESTS : 0)),
        },
        events: [
          {
            text: hot
              ? "Bread and a hot stew at your own table"
              : "Bread, olives and cheese at your own table",
          },
        ],
      };
    }
    case "sweep": {
      if (ctx.placeId !== HOME_ID) return fail("Sweep your own floor");
      const home = swept(life.home, action.patch);
      if (!home) return fail("It is clean there");
      return {
        ok: true,
        life: { ...life, home, energy: clamp(life.energy - SWEEP_TIRES) },
        events: home.dust ? [] : [{ text: "The whole floor is clean" }],
      };
    }
    case "furnish":
    case "improve": {
      if (ctx.placeId !== HOME_ID) return fail("See to that at home");
      const deal =
        action.type === "furnish"
          ? furnish(life.home, life.denarii, action.thing)
          : improve(life.home, life.denarii);
      if (!deal.ok) return deal;
      const name =
        action.type === "furnish"
          ? THING[action.thing].name
          : ROOMS[deal.home.level].name;
      return {
        ok: true,
        life: {
          ...pay(life, ctx, -deal.cost, `${name}, for the house`),
          home: deal.home,
        },
        events: [{ text: `${name}: yours`, amount: -deal.cost }],
      };
    }
    case "worship": {
      if (ctx.place !== "church" && ctx.place !== "mosque")
        return fail("Pray at the church or the mosque");
      const bit = ctx.place === "church" ? 1 : 2;
      const first = !(life.today.prayed & bit);
      return {
        ok: true,
        life: {
          ...life,
          energy: clamp(life.energy + (first ? PRAYER_RESTS : 0)),
          today: { ...life.today, prayed: life.today.prayed | bit },
        },
        events: [
          {
            text: first ? "You rise lighter than you knelt" : "You have prayed",
          },
        ],
      };
    }
    case "rentRoom": {
      if (ctx.place !== "insula" || !ctx.placeId)
        return fail("Rooms are let at the insula's door");
      if (life.denarii < RENT_WEEK)
        return fail(`A week's rent is ${RENT_WEEK} denarii`);
      const from =
        life.room && life.room.id === ctx.placeId
          ? Math.max(life.room.until, ctx.day)
          : ctx.day;
      const done = pay(life, ctx, -RENT_WEEK, "A week's rent");
      return {
        ok: true,
        life: { ...done, room: { id: ctx.placeId, until: from + RENT_DAYS } },
        events: [
          {
            text: `A room on the top floor, yours for ${RENT_DAYS} days`,
            amount: -RENT_WEEK,
          },
        ],
      };
    }
    case "buy":
    case "sell": {
      if (ctx.place !== "shop") return fail("Find an armourer first");
      if (!isItem(action.item)) return fail("They have no such thing");
      const buying = action.type === "buy";
      const deal = buying
        ? buy(life.kit, life.denarii, action.item)
        : sell(life.kit, action.item);
      if (!deal.ok) return deal;
      const { name } = ITEMS[action.item];
      return {
        ok: true,
        life: {
          ...pay(
            life,
            ctx,
            -deal.cost,
            `${name}, ${buying ? "bought" : "sold"}`,
          ),
          kit: deal.kit,
        },
        events: [
          {
            text: buying ? `${name}: yours` : `${name}: sold`,
            amount: -deal.cost,
          },
        ],
      };
    }
    case "wield": {
      const deal = wield(life.kit, action.item);
      return deal.ok
        ? { ok: true, life: { ...life, kit: deal.kit }, events: [] }
        : deal;
    }
    case "bandage": {
      const deal = bindUp(life.kit);
      return deal.ok
        ? {
            ok: true,
            life: { ...life, kit: deal.kit },
            events: [{ text: "You bind your wounds" }],
          }
        : deal;
    }
    case "trade": {
      if (!ctx.stall) return fail("Find a stall first");
      if (!isWare(action.ware)) return fail("They have no such thing");
      const buys = action.buys === true;
      const done = deal(
        { stall: ctx.stall, day: ctx.day, index: ctx.index ?? {} },
        { goods: life.goods, purse: life.denarii, sold: life.today.sold },
        action.ware,
        buys,
      );
      if (!done.ok) return done;
      const { name } = WARES[action.ware];
      const paid = pay(
        life,
        ctx,
        -done.cost,
        `${name}, ${buys ? "bought" : "sold"}`,
      );
      return {
        ok: true,
        life: {
          ...paid,
          goods: done.goods,
          today: { ...paid.today, sold: done.sold },
        },
        events: [
          { text: `${name}: ${buys ? "yours" : "sold"}`, amount: -done.cost },
        ],
      };
    }
    case "taste": {
      if (!isWare(action.ware)) return fail("You have none");
      const { name, feeds = 0, rests = 0 } = WARES[action.ware];
      if (heldOf(life.goods, action.ware) < 1) return fail("You have none");
      if (!feeds) return fail("That is not for eating");
      if (life.hunger > 90 && (!rests || life.energy > 90))
        return fail("You are not hungry");
      return {
        ok: true,
        life: {
          ...life,
          goods: withWare(life.goods, action.ware, -1),
          hunger: clamp(life.hunger + feeds),
          energy: clamp(life.energy + rests),
        },
        events: [{ text: `${name}: the better for it` }],
      };
    }
    case "service": {
      const trade = ctx.stall?.trade;
      if (trade === "cook") {
        if (life.hunger > 90) return fail("You are not hungry");
        if (life.denarii < STEW.price)
          return fail(`A bowl is ${STEW.price} denarii`);
        const paid = pay(life, ctx, -STEW.price, "A bowl at the cook-shop");
        return {
          ok: true,
          life: {
            ...paid,
            hunger: clamp(paid.hunger + STEW.feeds),
            energy: clamp(paid.energy + STEW.rests),
          },
          events: [{ text: "A bowl of hot stew", amount: -STEW.price }],
        };
      }
      if (trade === "barber") {
        if (life.today.shaved) return fail("You have been to the barber today");
        if (life.denarii < SHAVE.price)
          return fail(`He asks ${SHAVE.price} denarii`);
        const paid = pay(life, ctx, -SHAVE.price, "The barber");
        return {
          ok: true,
          life: {
            ...paid,
            energy: clamp(paid.energy + SHAVE.rests),
            today: { ...paid.today, shaved: true },
          },
          events: [
            { text: "Trimmed, oiled and full of gossip", amount: -SHAVE.price },
          ],
        };
      }
      return fail("Find a cook-shop or a barber");
    }
    case "invest": {
      if (!ctx.stall || !ctx.placeId) return fail("Find a stall first");
      if (life.shares.includes(ctx.placeId))
        return fail("You are a partner here already");
      if (life.shares.length >= SHARES_MOST)
        return fail(`${SHARES_MOST} shares are all one person can look after`);
      if (life.denarii < SHARE) return fail(`A share is ${SHARE} denarii`);
      const { name } = TRADERS[ctx.stall.trade];
      return {
        ok: true,
        life: {
          ...pay(life, ctx, -SHARE, `A share: ${name.toLowerCase()}`),
          shares: [...life.shares, ctx.placeId],
        },
        events: [
          { text: "Partners! Your share comes nightly", amount: -SHARE },
        ],
      };
    }
    case "bank": {
      const n = action.amount;
      if (ctx.stall?.trade !== "banker") return fail("Find a banker first");
      if (!Number.isSafeInteger(n) || n === 0) return fail("How much?");
      if (n > life.denarii) return fail("You don't have that much on you");
      if (-n > life.box) return fail("You don't have that much saved");
      const fee = n > 0 ? bankFee(n) : 0;
      if (n > 0 && n <= fee) return fail("That is too little to be worth it");
      const moved = pay(
        life,
        ctx,
        -n,
        n > 0 ? "Left with a banker" : "Drawn from a banker",
      );
      return {
        ok: true,
        // Neither earned nor spent, but for his part of it.
        life: {
          ...moved,
          box: life.box + n - fee,
          today: { ...life.today, spent: life.today.spent + fee },
          totals: life.totals,
        },
        events: [
          {
            text:
              n > 0
                ? `Sent to your strongbox, less ${fee} for the banker`
                : "Out of your strongbox",
            amount: -n,
          },
        ],
      };
    }
    case "strongbox": {
      const n = action.amount;
      if (ctx.place !== "home") return fail("Your strongbox is in your room");
      if (!Number.isSafeInteger(n) || n === 0) return fail("How much?");
      if (n > life.denarii) return fail("You don't have that much on you");
      if (-n > life.box) return fail("You don't have that much saved");
      const moved = pay(
        life,
        ctx,
        -n,
        n > 0 ? "Into the strongbox" : "Out of the strongbox",
      );
      return {
        ok: true,
        // Neither earned nor spent.
        life: {
          ...moved,
          box: life.box + n,
          today: life.today,
          totals: life.totals,
        },
        events: [
          {
            text: n > 0 ? "Locked away in your room" : "Out of your strongbox",
            amount: -n,
          },
        ],
      };
    }
    case "hireHorse": {
      if (ctx.place !== "stable") return fail("Horses are let at a stable");
      if (life.horse) return fail("You already have a horse");
      if (life.carrying || life.basket) return fail("Finish your work first");
      if (ctx.hour >= STABLE_SHUTS)
        return fail("The stable is shut until morning");
      if (life.denarii < HORSE_HIRE)
        return fail(`A horse costs ${HORSE_HIRE} denarii for the day`);
      return {
        ok: true,
        life: {
          ...pay(life, ctx, -HORSE_HIRE, "A horse for the day"),
          horse: true,
        },
        events: [
          {
            text: "A saddle horse, yours until nightfall",
            amount: -HORSE_HIRE,
          },
        ],
      };
    }
    case "hireBoat": {
      if (ctx.place !== "boats") return fail("Skiffs are let at a landing");
      if (life.boat) return fail("You already have a boat");
      if (life.carrying || life.basket) return fail("Finish your work first");
      if (life.denarii < BOAT_HIRE)
        return fail(`A skiff costs ${BOAT_HIRE} denarii for the day`);
      return {
        ok: true,
        life: {
          ...pay(life, ctx, -BOAT_HIRE, "A skiff for the day"),
          boat: true,
        },
        events: [
          { text: "A skiff, yours until nightfall", amount: -BOAT_HIRE },
        ],
      };
    }
    case "sellFish": {
      if (ctx.place !== "fishmonger") return fail("Find the fishmonger first");
      const n = howMany(life.fish);
      if (n < 1) return fail("You have no fish to sell");
      const sum = worth(life.fish);
      return {
        ok: true,
        life: {
          ...pay(life, ctx, sum, `${n} fish sold at the Emporium`),
          fish: NO_FISH,
        },
        events: [{ text: "Fresh from the Tiber: sold", amount: sum }],
      };
    }
    case "cookFish": {
      if (ctx.place !== "fishmonger") return fail("Find the fishmonger first");
      // The smallest one: the others are worth more.
      const i = life.fish.findIndex((n) => n > 0);
      if (i < 0) return fail("You have no fish");
      if (life.hunger > 90) return fail("You are not hungry");
      const fish: Catch = [...life.fish];
      fish[i]--;
      return {
        ok: true,
        life: { ...life, fish, hunger: clamp(life.hunger + FISH_FOOD) },
        events: [{ text: "He fries it for you, with garum" }],
      };
    }
    case "stealHorse": {
      if (ctx.place !== "stable" && ctx.place !== "rail")
        return fail("There is no horse here");
      if (life.horse) return fail("You already have a horse");
      if (life.carrying || life.basket) return fail("Your hands are full");
      return {
        ok: true,
        life: {
          ...life,
          horse: true,
          horseStolen: true,
          heat: hotter(life.heat, HEAT.horse),
        },
        events: [{ text: "Stop, thief! That's my horse!", bad: true }],
      };
    }
    case "snatchHorse":
      // Whoever has a horse already leaves it for this one.
      if (life.carrying || life.basket) return fail("Your hands are full");
      return {
        ok: true,
        life: {
          ...life,
          horse: true,
          horseStolen: true,
          heat: hotter(life.heat, HEAT.horse),
        },
        events: [{ text: "Stop, thief! That's my horse!", bad: true }],
      };
    case "stealCart":
      if (life.carrying || life.basket) return fail("Your hands are full");
      return {
        ok: true,
        life: { ...life, heat: hotter(life.heat, HEAT.horse) },
        events: [{ text: "Thief! My cart!", bad: true }],
      };
    case "pickPocket": {
      if (life.carrying || life.basket) return fail("Your hands are full");
      if (life.today.stolen >= DAILY) return fail("No more easy purses today");
      const [a, b] = ctx.luck ?? [1, 0];
      if (!action.cold && a < NOTICED)
        return {
          ok: true,
          life: { ...life, heat: hotter(life.heat, HEAT.noticed) },
          events: [{ text: "Thief! They felt your hand", bad: true }],
        };
      const got = 1 + Math.floor(b * 4);
      return {
        ok: true,
        life: {
          ...steal(life, ctx, got, "A purse picked in the street"),
          heat: hotter(life.heat, HEAT.picked),
        },
        events: [{ text: "You pick their purse", amount: got }],
      };
    }
    case "caught": {
      if (life.heat <= 0) return fail("The watch has nothing against you");
      return {
        ok: true,
        life: {
          ...life,
          kit: disarmed(life.kit),
          heat: 0,
          loot: 0,
          horse: life.horse && !life.horseStolen,
          horseStolen: false,
        },
        events: [
          {
            text: armed(life.kit)
              ? "Caught! You lose your weapons and go to the cells"
              : "Caught! You go to the cells",
            bad: true,
          },
        ],
      };
    }
    case "sleep": {
      if (ctx.place !== "home") return fail("You sleep in your own room");
      // In one's own bed one can lie down at any hour.
      const own = ctx.placeId === HOME_ID;
      if (!own && ctx.hour < BEDTIME) return fail("Too early to sleep");
      return {
        ok: true,
        life,
        events: [
          {
            text: own
              ? "You lie down at home"
              : "You climb the stairs to your room",
            endDay: true,
          },
        ],
      };
    }
  }
}

/** What a place in the race still brings, `won` already this day: the best
 * place of the day is paid for, not every race. */
export function prizeLeft(place: number, won: number) {
  return Math.max(0, (PRIZES[place - 1] ?? 0) - won);
}

/** Tired by the race, and paid for the place. */
export const RACE_TIRES = 6;
export function raced(
  life: Life,
  ctx: { day: number; hour: number },
  place: number,
): { life: Life; prize: number } {
  const prize = prizeLeft(place, life.today.prizes);
  const paid =
    prize > 0 ? pay(life, ctx, prize, "Prize in the swimming race") : life;
  return {
    prize,
    life: {
      ...paid,
      energy: clamp(paid.energy - RACE_TIRES),
      today: { ...paid.today, prizes: paid.today.prizes + prize },
    },
  };
}

/** The same for a place among the chariots. */
export const palmLeft = (place: number, won: number) =>
  Math.max(0, (PALMS[place - 1] ?? 0) - won);
const DRIVE_TIRES = 10;
export function drove(
  life: Life,
  ctx: { day: number; hour: number },
  place: number,
): { life: Life; prize: number } {
  const prize = palmLeft(place, life.today.palms);
  const paid =
    prize > 0 ? pay(life, ctx, prize, "Prize in the chariot race") : life;
  return {
    prize,
    life: {
      ...paid,
      energy: clamp(paid.energy - DRIVE_TIRES),
      today: { ...paid.today, palms: paid.today.palms + prize },
    },
  };
}

/** What a win at this level of the arena brings, after so many this day. */
export const winPays = (level: number, wins: number) =>
  level > 0 && wins < PAID_WINS ? purseFor(level) : 0;
const FIGHT_TIRES = 8;
/** After a fight: level 0 is practice at the school. */
export function fought(
  life: Life,
  ctx: { day: number; hour: number },
  level: number,
  won: boolean,
): { life: Life; prize: number } {
  const prize = won ? winPays(level, life.today.wins) : 0;
  const paid =
    prize > 0 ? pay(life, ctx, prize, "A win in the Colosseum") : life;
  const match = won && level > 0 ? 1 : 0;
  return {
    prize,
    life: {
      ...paid,
      energy: clamp(paid.energy - (level ? FIGHT_TIRES : FIGHT_TIRES / 2)),
      arms: {
        trained: paid.arms.trained || won,
        won: paid.arms.won + match,
      },
      today: { ...paid.today, wins: paid.today.wins + match },
    },
  };
}

/** One more on the string, if there is room. */
export const caughtFish = (life: Life, i: number): Life =>
  howMany(life.fish) >= FULL || !FISH[i]
    ? life
    : { ...life, fish: withFish(life.fish, i) };

/** A second in the water of the baths. */
export const soaked = (life: Life): Life => ({
  ...life,
  energy: clamp(life.energy + RESTS),
});
/** Long enough in one room's water for it to count. */
export function washed(
  life: Life,
  room: RoomId,
): { life: Life; fresh: boolean } {
  const all = life.today.washed | BIT[room];
  const fresh = all === ALL && life.today.washed !== ALL;
  return {
    fresh,
    life: {
      ...life,
      energy: clamp(life.energy + (fresh ? FRESH : 0)),
      today: { ...life.today, washed: all },
    },
  };
}

/** Stolen money: in the purse, but the watch would have it back. */
export function steal(
  life: Life,
  ctx: { day: number; hour: number },
  amount: number,
  what: string,
): Life {
  const done = pay(life, ctx, amount, what);
  return {
    ...done,
    loot: life.loot + amount,
    today: { ...done.today, stolen: done.today.stolen + amount },
  };
}

/** Asleep in your room by day: rest comes back this fast, and hunger slows. */
const REST_PER_HOUR = 12;

/**
 * The clock moves on by `hours` while the player lives: hunger and
 * tiredness grow; or, asleep, rest comes back.
 */
export function tick(
  life: Life,
  hours: number,
  hour: number,
  asleep = false,
  /** In their own bed, not a rented one. */
  own = false,
): Life {
  const rest = REST_PER_HOUR * (own && owns(life.home, "bed") ? 2 : 1);
  const tires = TIRE_PER_HOUR * (1 - EASED_MOST * life.eased);
  return {
    ...life,
    hour,
    hunger: clamp(life.hunger - HUNGER_PER_HOUR * hours * (asleep ? 0.5 : 1)),
    energy: clamp(life.energy + (asleep ? rest : -tires) * hours),
  };
}

export type DaySummary = {
  day: number;
  tally: DayTally;
  /** Slept in their room, or out under a portico. */
  home: boolean;
  /** The rent ran out with this night. */
  roomLost: boolean;
  /** What their shares in stalls brought. */
  shares: number;
  denarii: number;
};

/**
 * Night: sleep (well, at home; badly, anywhere else), and wake on the next
 * morning. The caller moves the city's day on too.
 */
export function endDay(
  life: Life,
  ctx: {
    day: number;
    firstHour: number;
    /** Slept under a roof; and under their own. */
    home: boolean;
    own?: boolean;
  },
): { life: Life; summary: DaySummary } {
  const next = ctx.day + 1;
  const roomLost = !!life.room && life.room.until <= next;
  const shares = life.shares.reduce((n, id) => n + takings(id, ctx.day), 0);
  const richer =
    shares > 0
      ? pay(life, { day: ctx.day, hour: life.hour }, shares, "From your shares")
      : life;
  const summary: DaySummary = {
    day: ctx.day,
    tally: life.today,
    home: ctx.home,
    roomLost,
    shares,
    denarii: richer.denarii,
  };
  return {
    life: {
      ...richer,
      day: next,
      hour: ctx.firstHour,
      carrying: false,
      // Bread not delivered by nightfall goes back to the baker.
      basket: null,
      energy: ctx.home ? 100 : 60,
      hunger: clamp(life.hunger - 10),
      eased: ctx.own ? ease(life.home) : 0,
      home: dusty(life.home, next),
      bread: life.bread + (owns(life.home, "mill") ? 1 : 0),
      room: roomLost ? null : life.room,
      // The groom fetches it in the evening.
      horse: false,
      horseStolen: false,
      boat: false,
      // Yesterday's catch is for the cats.
      fish: NO_FISH,
      // By morning the watch has other things to do.
      heat: 0,
      loot: 0,
      today: NEW_DAY,
      totals: { ...richer.totals, days: richer.totals.days + 1 },
    },
    summary,
  };
}

/** A new life, arriving in the city. */
export function newLife(
  character: Character,
  at: { x: number; z: number; yaw: number },
  ctx: { day: number; hour: number },
): Life {
  const life: Life = {
    version: LIFE_VERSION,
    character,
    denarii: 0,
    ledger: [],
    hunger: 80,
    energy: 100,
    bread: START_BREAD,
    carrying: false,
    basket: null,
    trade: null,
    home: FIRST_HOME,
    eased: 0,
    room: null,
    horse: false,
    horseStolen: false,
    boat: false,
    fish: NO_FISH,
    goods: {},
    shares: [],
    arms: { trained: false, won: 0 },
    heat: 0,
    kills: 0,
    loot: 0,
    box: 0,
    kit: EMPTY,
    jail: 0,
    day: ctx.day,
    hour: ctx.hour,
    at,
    today: NEW_DAY,
    totals: { days: 0, sacks: 0, deliveries: 0, earned: 0 },
    nextEntry: 1,
  };
  const funded = pay(
    life,
    { day: ctx.day, hour: ctx.hour },
    START_DENARII,
    "Savings brought to Rome",
  );
  // Savings are not the day's earnings.
  return {
    ...funded,
    today: life.today,
    totals: life.totals,
  };
}

/**
 * How the body is held back: a sack, walk only; a basket, no jumping; faint
 * with hunger or tiredness, no running.
 */
export function limits(life: Life) {
  const weak = life.hunger < FAINT || life.energy < FAINT;
  return {
    canRun: !life.carrying && !weak,
    canJump: !life.carrying && !life.basket,
    /** Times the walking pace. */
    pace: life.carrying ? 0.85 : weak ? 0.8 : 1,
  };
}

/** A saved life, if it is one this version can read. */
export function readLife(raw: unknown): Life | null {
  const l = raw as Life | null;
  if (!l || typeof l !== "object" || l.version !== LIFE_VERSION) return null;
  if (typeof l.denarii !== "number" || !l.character?.name) return null;
  // Lives saved before the baker's trade, and before the stables.
  return {
    ...l,
    basket: l.basket ?? null,
    // And before everyone had a home of their own.
    home: readHome(l.home),
    eased: l.eased ?? 0,
    horse: l.horse ?? false,
    horseStolen: l.horseStolen ?? false,
    boat: l.boat ?? false,
    fish: readCatch(l.fish),
    goods: readGoods(l.goods),
    shares: Array.isArray(l.shares)
      ? l.shares.filter((s) => typeof s === "string").slice(0, SHARES_MOST)
      : [],
    arms: { trained: l.arms?.trained === true, won: l.arms?.won ?? 0 },
    heat: l.heat ?? 0,
    kills: l.kills ?? 0,
    loot: l.loot ?? 0,
    box: l.box ?? 0,
    kit: readKit(l.kit),
    jail: l.jail ?? 0,
    today: { ...NEW_DAY, ...l.today },
    totals: { ...l.totals, deliveries: l.totals.deliveries ?? 0 },
  };
}
