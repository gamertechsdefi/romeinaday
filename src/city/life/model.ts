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

export const LIFE_VERSION = 1;

export type Sex = "male" | "female";

export type Character = {
  name: string;
  sex: Sex;
  /** 0..5, light to dark (people/agents.ts SKIN_TONES). */
  skin: number;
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
  /** A rented room, paid up to (not including) this day. */
  room: { id: string; until: number } | null;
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
};

const NEW_DAY: DayTally = {
  earned: 0,
  spent: 0,
  sacks: 0,
  deliveries: 0,
  loaves: 0,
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
/** A room in an insula, a week paid in advance. */
export const RENT_WEEK = 21;
export const RENT_DAYS = 7;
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
const LEDGER_KEEP = 80;

/** The price of a loaf at the day's wheat price (1 = the Edict's). */
export function loafPrice(wheatIndex: number) {
  return Math.max(2, Math.round(6 * wheatIndex));
}

/** Where the player stands, as the rules care: what kind of place. */
export type PlaceKind =
  | "barges"
  | "measurers"
  | "bakery"
  | "customer"
  | "insula"
  | "home";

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
  /** The next basket the baker has ready, if the player asks for one. */
  delivery?: Basket;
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
  | { type: "sleep" }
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
  /** The clock moves on by this many hours, and the player arrives `to`. */
  travel?: { hours: number; to: string };
};

export type Result =
  | { ok: true; life: Life; events: Event[] }
  | { ok: false; reason: string };

function fail(reason: string): Result {
  return { ok: false, reason };
}

function pay(life: Life, ctx: Context, amount: number, what: string): Life {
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
/** A litter's hire: a fare, and so much for each stretch of the way. */
export const LITTER_FARE = 2;
export const LITTER_PER_METRES = 400;

/** How long a journey takes, in clock hours, and what it costs. */
export function journey(metres: number, mode: TravelMode) {
  const way = metres * STREETS;
  const hours = way / (mode === "foot" ? WALK_MPS : LITTER_MPS) / 3600;
  const price =
    mode === "litter" ? LITTER_FARE + Math.round(way / LITTER_PER_METRES) : 0;
  return { hours, price };
}

/** Whether the barges are being unloaded at this hour. */
export function quayOpen(hour: number) {
  return hour >= QUAY_HOURS[0] && hour < QUAY_HOURS[1];
}

/** Apply one action. Pure: the same life, action and context give the same result. */
export function apply(life: Life, action: Action, ctx: Context): Result {
  switch (action.type) {
    case "takeWork": {
      if (life.trade === action.trade)
        return fail(
          action.trade === "porter"
            ? "You already carry for the guild"
            : "You already work for the baker",
        );
      if (life.carrying || life.basket)
        return fail("Finish the work you have in hand first");
      if (action.trade === "porter") {
        if (ctx.place !== "measurers")
          return fail("Ask for work at the measurers' table");
        return {
          ok: true,
          life: { ...life, trade: "porter" },
          events: [
            {
              text: `The guild of porters takes you on: ${PAY_PER_SACK} denarii for every sack tallied`,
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
            text: "The baker takes you on: carry his bread to his customers, mornings",
          },
        ],
      };
    }
    case "takeBasket": {
      if (ctx.place !== "bakery" || ctx.placeId !== ctx.bakehouse)
        return fail("The baskets go out from the baker's by the Emporium");
      if (life.trade !== "baker") return fail("Only the baker's hands deliver");
      if (life.basket) return fail("You already carry a basket");
      if (life.carrying) return fail("Not with a sack on your shoulder");
      if (!bakeryOpen(ctx.hour))
        return fail("The baking is done: come back before dawn");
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
      if (life.carrying)
        return fail("Hand in the sack first: it is the guild's");
      const { hours, price } = journey(t.metres, action.mode);
      if (ctx.hour + hours >= t.lastHour)
        return fail("You wouldn't get there before dark");
      if (life.denarii < price)
        return fail(`The bearers want ${price} denarii`);
      const walked = action.mode === "foot";
      const moved: Life = {
        ...life,
        // On top of the hours' own tiredness (see tick): on foot the way
        // tires you as much again; carried, you rest a little.
        energy: clamp(
          life.energy - TIRE_PER_HOUR * hours * (walked ? 1 : -1.5),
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
            text: walked
              ? `You walk there: ${time} through the streets`
              : `Bearers carry you there in ${time}`,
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
      if (!quayOpen(ctx.hour))
        return fail("The barges are not being unloaded now");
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
    case "sleep": {
      if (ctx.place !== "home") return fail("You sleep in your own room");
      if (ctx.hour < BEDTIME) return fail("Too early to sleep");
      return {
        ok: true,
        life,
        events: [{ text: "You climb the stairs to your room", endDay: true }],
      };
    }
  }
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
): Life {
  return {
    ...life,
    hour,
    hunger: clamp(life.hunger - HUNGER_PER_HOUR * hours * (asleep ? 0.5 : 1)),
    energy: clamp(
      life.energy + (asleep ? REST_PER_HOUR : -TIRE_PER_HOUR) * hours,
    ),
  };
}

export type DaySummary = {
  day: number;
  tally: DayTally;
  /** Slept in their room, or out under a portico. */
  home: boolean;
  /** The rent ran out with this night. */
  roomLost: boolean;
  denarii: number;
};

/**
 * Night: sleep (well, at home; badly, anywhere else), and wake on the next
 * morning. The caller moves the city's day on too.
 */
export function endDay(
  life: Life,
  ctx: { day: number; firstHour: number; home: boolean },
): { life: Life; summary: DaySummary } {
  const next = ctx.day + 1;
  const roomLost = !!life.room && life.room.until <= next;
  const summary: DaySummary = {
    day: ctx.day,
    tally: life.today,
    home: ctx.home,
    roomLost,
    denarii: life.denarii,
  };
  return {
    life: {
      ...life,
      day: next,
      hour: ctx.firstHour,
      carrying: false,
      // Bread not delivered by nightfall goes back to the baker.
      basket: null,
      energy: ctx.home ? 100 : 60,
      hunger: clamp(life.hunger - 10),
      room: roomLost ? null : life.room,
      today: NEW_DAY,
      totals: { ...life.totals, days: life.totals.days + 1 },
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
    room: null,
    day: ctx.day,
    hour: ctx.hour,
    at,
    today: NEW_DAY,
    totals: { days: 0, sacks: 0, deliveries: 0, earned: 0 },
    nextEntry: 1,
  };
  const funded = pay(
    life,
    { day: ctx.day, hour: ctx.hour, wheatIndex: 1, place: null },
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
  // Lives saved before the baker's trade.
  return {
    ...l,
    basket: l.basket ?? null,
    today: { ...NEW_DAY, ...l.today },
    totals: { ...l.totals, deliveries: l.totals.deliveries ?? 0 },
  };
}
