/**
 * Dealing at a stall, from the player's side: a life's dealings go to the
 * server; a visitor's are kept on this device, like their purse
 * (crime/visitor.ts), by the same rules.
 */
import { crimeNow, note, openPanel, show } from "../crime/state";
import { placeById } from "../life/places";
import { getLife, lifeActions } from "../life/store";
import { getCity } from "../state/store";
import { deal, STEW, WARES, type WareId, withWare } from "./wares";

/** What E does at a stall, as the walker's prompt. */
export function stallHint(id: string) {
  const stall = placeById(id)?.stall;
  switch (stall?.trade) {
    case undefined:
      return null;
    case "cook":
      return "E · Stop at the cook-shop";
    case "barber":
      return "E · Stop at the barber";
    case "banker":
      return "E · See the banker";
    case "merchant":
      return "E · Trade in wine and oil";
    case "grocer":
      return "E · Trade in fruit and honey";
    case "butcher":
      return "E · Trade in sausage and cheese";
    case "spicer":
      return "E · Trade in spices";
    case "potter":
      return "E · Trade in pots and lamps";
    case "draper":
      return "E · Trade in cloth and sandals";
    case "glazier":
      return "E · Trade in glass";
    case "smith":
      return "E · Trade in iron tools";
  }
}

export function openStall(id: string) {
  show({ stall: id });
  openPanel("stall");
}

const living = () => {
  const l = getLife();
  return l.living && !!l.life;
};

/** The day a visitor's sales were made: the next, dealers want more. */
let soldOn = -1;
/** One thing over the counter: bought, or sold. */
export function trade(ware: WareId, buys: boolean) {
  if (living()) return void lifeActions.act({ type: "trade", ware, buys });
  const { stall: id, goods, purse } = crimeNow();
  const stall = id ? placeById(id)?.stall : null;
  if (!stall) return;
  const { day, index } = getCity().economy;
  if (day !== soldOn) show({ sold: {} });
  soldOn = day;
  const { sold } = crimeNow();
  const done = deal({ stall, day, index }, { goods, purse, sold }, ware, buys);
  if (!done.ok) return note(done.reason);
  show({ goods: done.goods, sold: done.sold, purse: purse - done.cost });
}

/** Something to eat or drink, out of the bag. A visitor is never hungry:
 * it does their bruises good. */
export function taste(ware: WareId) {
  if (living()) return void lifeActions.act({ type: "taste", ware });
  const { goods, health } = crimeNow();
  if (!goods[ware] || !WARES[ware].feeds) return;
  show({
    goods: withWare(goods, ware, -1),
    health: Math.min(100, health + 8),
  });
}

/** A bowl at the cook-shop, or the barber's chair. */
export function serve() {
  if (living()) return void lifeActions.act({ type: "service" });
  const { stall: id, purse, health } = crimeNow();
  if ((id ? placeById(id)?.stall?.trade : null) !== "cook")
    return note("He bows: guests of the emperor are never charged");
  if (purse < STEW.price) return note(`A bowl is ${STEW.price} denarii`);
  show({ purse: purse - STEW.price, health: Math.min(100, health + 20) });
}
