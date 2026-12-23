/**
 * The city as the server knows it: the same generated people and places as
 * the browser's (life/places.ts needs the bread queues), and the grain
 * economy, run forward day by day for the price of bread.
 */
import {
  advance,
  type Economy,
  startingEconomy,
} from "../src/city/economy/simulate";
import { lifePlaces } from "../src/city/life/places";
import { setAgents } from "../src/city/people/agents";
import { generatePeople } from "../src/city/people/generatePeople";

/** Lay out the city's people and the places of a life. */
export function loadWorld() {
  setAgents(generatePeople());
  return lifePlaces().length;
}

let economy: Economy = startingEconomy();

/** The day's wheat price, as an index on the Edict's (1 = the Edict's). */
export function wheatIndex(day: number) {
  if (day < economy.day) economy = startingEconomy();
  if (day > economy.day) economy = advance(economy, day - economy.day);
  return economy.index.wheat;
}
