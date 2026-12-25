/**
 * What a life needs next, and where to go for it: shown on the HUD with a
 * pointer, so a newcomer finds their way round a city they don't know.
 */
import { BEDTIME, bakeryOpen, type Life, quayOpen } from "./model";
import { BAKEHOUSE, nearest, type Place, placeById } from "./places";

export type Objective = { text: string; place: Place | null };

/** Too far to send anyone on foot without saying so. */
const FAR = 700;

export function objective(
  life: Life,
  hour: number,
  x: number,
  z: number,
): Objective {
  // Their own home; or the room they rent, when that is nearer.
  const own = placeById("home");
  const rented = life.room ? placeById(life.room.id) : null;
  const off = (p: Place | null) =>
    p ? Math.hypot(p.x - x, p.z - z) : Number.POSITIVE_INFINITY;
  const home = off(rented) < off(own) ? rented : own;
  if (life.hunger < 35) {
    if (life.bread > 0) return { text: "Hungry: eat a loaf (F)", place: null };
    return {
      text: "Hungry: buy bread",
      place:
        life.trade === "baker" ? placeById(BAKEHOUSE) : nearest("bakery", x, z),
    };
  }
  if (life.carrying)
    return {
      text: "Carry the sack to the measurers",
      place: placeById("measurers"),
    };
  if (life.basket)
    return {
      text: `Take the bread to ${life.basket.name}`,
      place: placeById(life.basket.to),
    };
  if (hour >= BEDTIME) {
    return {
      text: off(home) > FAR ? "Go home to bed (T to travel)" : "Go home to bed",
      place: home,
    };
  }
  if (life.trade === "baker") {
    if (bakeryOpen(hour))
      return {
        text: "Fetch a basket from the baker's",
        place: placeById(BAKEHOUSE),
      };
    return {
      text: "The baking is done: the afternoon is yours (T to travel)",
      place: home,
    };
  }
  if (life.trade !== "porter") {
    const measurers = placeById("measurers");
    return {
      text:
        off(measurers) > FAR
          ? "Find work at the Emporium (T to travel)"
          : "Ask the measurers for work, or the baker",
      place: measurers,
    };
  }
  if (quayOpen(hour))
    return { text: "Fetch a sack from the barges", place: placeById("barges") };
  return { text: "The barges are done for the day", place: home };
}
