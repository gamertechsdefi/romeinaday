/**
 * What the rules need to know about where a life stands: the place
 * underfoot, the next basket the baker has ready. Worked out by the game
 * server from where it last saw the player (and by the browser, for hints).
 */
import { roomIn } from "../homes/plan";
import type { Prices } from "../trade/wares";
import {
  type Basket,
  basketPay,
  type Context,
  HOME_ID,
  type Life,
} from "./model";
import { BAKEHOUSE, lifePlaces, placeAt, placeById } from "./places";

/**
 * The basket the baker has ready next: a customer in turn (a different
 * round each day), and its pay by the distance from the shop.
 */
export function nextBasket(life: Life): Basket | undefined {
  const shop = placeById(BAKEHOUSE);
  const customers = lifePlaces().filter((p) => p.kind === "customer");
  if (!shop || customers.length === 0) return undefined;
  const k = (life.totals.deliveries * 5 + life.day * 3) % customers.length;
  const to = customers[k];
  return {
    to: to.id,
    name: to.name,
    pay: basketPay(Math.hypot(to.x - shop.x, to.z - shop.z)),
  };
}

/** The rules' view of a life standing at (x, z) at this day and hour. */
export function contextAt(
  life: Life,
  x: number,
  z: number,
  time: { day: number; hour: number },
  index: Prices,
): Context {
  // On New Street: their own home, or a house of prayer.
  const room = roomIn(x, z);
  const place = room ? null : placeAt(x, z);
  const kind = place && place.kind !== "start" ? place.kind : null;
  const home = kind === "insula" && life.room?.id === place?.id ? "home" : kind;
  return {
    day: time.day,
    hour: time.hour,
    wheatIndex: index.wheat ?? 1,
    index,
    stall: room ? undefined : place?.stall,
    place: room ?? home,
    placeId: room === "home" ? HOME_ID : place?.id,
    bakehouse: BAKEHOUSE,
    delivery: nextBasket(life),
  };
}
