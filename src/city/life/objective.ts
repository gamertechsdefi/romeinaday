/**
 * What a life needs next, and where to go for it: shown on the HUD with a
 * pointer, so a newcomer finds their way round a city they don't know.
 */
import { BEDTIME, bakeryOpen, type Life, quayOpen, RENT_WEEK } from "./model";
import { BAKEHOUSE, nearest, type Place, placeById } from "./places";

export type Objective = { text: string; place: Place | null };

export function objective(
  life: Life,
  hour: number,
  x: number,
  z: number,
): Objective {
  const home = life.room ? placeById(life.room.id) : null;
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
    if (home) return { text: "Go home to bed", place: home };
    if (life.denarii >= RENT_WEEK)
      return { text: "Rent a room before dark", place: placeById("insula") };
    return {
      text: "No room for the night: you'll sleep under a portico",
      place: null,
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
  if (life.trade !== "porter")
    return {
      text: "Ask the measurers for work, or the baker",
      place: placeById("measurers"),
    };
  if (quayOpen(hour))
    return { text: "Fetch a sack from the barges", place: placeById("barges") };
  return { text: "The barges are done for the day", place: home };
}
