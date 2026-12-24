/**
 * What the player can do where they stand, while living a life: the hint the
 * walker shows, the action E sends to the rules, and a second one on R where
 * a place offers two (the baker's: work, or a loaf).
 */

import { tiedAt } from "../ride/tied";
import { nextBasket } from "./context";
import {
  type Action,
  BEDTIME,
  bakeryOpen,
  HORSE_HIRE,
  type Life,
  loafPrice,
  PAY_PER_SACK,
  quayOpen,
  RENT_WEEK,
  STABLE_SHUTS,
  STAFF_DISCOUNT,
} from "./model";
import { BAKEHOUSE, type Place, placeAt } from "./places";
import { getLife } from "./store";

type Do = { hint: string; action: Action | null };
export type Interaction = Do & {
  alt?: Do & {
    /** Opens the strongbox instead. */
    box?: true;
  };
};

function bakehouse(life: Life, hour: number, wheatIndex: number): Interaction {
  const full = loafPrice(wheatIndex);
  if (life.trade !== "baker") {
    return {
      hint: `E · Buy a loaf (${full} denarii)`,
      action: { type: "buyBread" },
      alt: {
        hint: "R · Ask the baker for work",
        action: { type: "takeWork", trade: "baker" },
      },
    };
  }
  const price = Math.max(1, Math.round(full * STAFF_DISCOUNT));
  const loaf: Do = {
    hint: `R · A loaf at the staff's price (${price} denarii)`,
    action: { type: "buyBread" },
  };
  if (life.basket)
    return {
      hint: `Take the bread to ${life.basket.name}`,
      action: null,
      alt: loaf,
    };
  if (!bakeryOpen(hour))
    return {
      hint: `E · A loaf at the staff's price (${price} denarii)`,
      action: { type: "buyBread" },
    };
  const next = nextBasket(life);
  return {
    hint: next
      ? `E · Take a basket for ${next.name} (+${next.pay} denarii)`
      : "No basket is ready",
    action: next ? { type: "takeBasket" } : null,
    alt: loaf,
  };
}

function at(
  life: Life,
  place: Place,
  hour: number,
  wheatIndex: number,
): Interaction | null {
  switch (place.kind) {
    case "barges":
      if (life.trade !== "porter")
        return { hint: "The measurers hire porters", action: null };
      if (life.carrying)
        return { hint: "Take the sack to the measurers", action: null };
      if (!quayOpen(hour))
        return { hint: "No unloading until morning", action: null };
      return { hint: "E · Lift a sack", action: { type: "pickUpSack" } };
    case "measurers":
      if (life.trade !== "porter")
        return {
          hint:
            life.trade === "baker"
              ? "E · Leave the baker's to carry for the guild"
              : "E · Ask for work as a porter",
          action: { type: "takeWork", trade: "porter" },
        };
      if (life.carrying)
        return {
          hint: `E · Hand over the sack (+${PAY_PER_SACK} denarii)`,
          action: { type: "deliverSack" },
        };
      return { hint: "Fetch a sack from the barges", action: null };
    case "bakery":
      if (place.id === BAKEHOUSE) return bakehouse(life, hour, wheatIndex);
      return {
        hint: `E · Buy a loaf (${loafPrice(wheatIndex)} denarii)`,
        action: { type: "buyBread" },
      };
    case "customer":
      if (life.basket?.to === place.id)
        return {
          hint: `E · Hand over the bread (+${life.basket.pay} denarii)`,
          action: { type: "deliverBasket" },
        };
      return null;
    case "insula":
      if (life.room?.id === place.id) {
        const alt = {
          hint: "R · Open your strongbox",
          action: null,
          box: true,
        } as const;
        return hour >= BEDTIME
          ? { hint: "E · Go up to bed", action: { type: "sleep" }, alt }
          : { hint: "Your room: come back in the evening", action: null, alt };
      }
      return {
        hint: `E · Rent a room (${RENT_WEEK} denarii a week)`,
        action: { type: "rentRoom" },
      };
    case "rail":
      if (life.horse || tiedAt(place.id) === 0) return null;
      return {
        hint: "Someone's horse, tied up",
        action: null,
        alt: { hint: "R · Steal it", action: { type: "stealHorse" } },
      };
    case "stable":
      if (life.horse)
        return { hint: "Your horse is yours until nightfall", action: null };
      if (hour >= STABLE_SHUTS)
        return {
          hint: "The stable is shut until morning",
          action: null,
          alt: { hint: "R · Steal a horse", action: { type: "stealHorse" } },
        };
      return {
        hint: `E · Hire a horse for the day (${HORSE_HIRE} denarii)`,
        action: { type: "hireHorse" },
        alt: { hint: "R · Steal a horse", action: { type: "stealHorse" } },
      };
    default:
      return null;
  }
}

export function interactionAt(
  x: number,
  z: number,
  hour: number,
  wheatIndex: number,
): Interaction | null {
  const { life, living } = getLife();
  if (!life || !living) return null;
  const place = placeAt(x, z);
  return place ? at(life, place, hour, wheatIndex) : null;
}
