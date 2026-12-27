/**
 * A visitor's body, purse and bag, which have no life on the server: the
 * same rules as a life's, kept on this device until the visit ends.
 */
import { homeStart } from "../homes/plan";
import { HORSE } from "../ride/horse";
import { requestWarp } from "../walk/warp";
import {
  armed,
  BANDAGE_HEALS,
  bindUp,
  buy,
  disarmed,
  ITEMS,
  type ItemId,
  sell,
  softened,
  type WeaponId,
  wield,
} from "./kit";
import {
  BEATEN_TO,
  BLEEDS_S,
  CARRIED_S,
  COMES_ROUND,
  cellSeconds,
  DOWN_S,
  deathTakes,
  HEAL_AFTER_S,
  HEALS,
  HEALTH,
  justice,
  RECOVERS,
  SAFE,
  STRANGER_BLOW,
  WATCH_BLOW,
} from "./rules";
import {
  beaten,
  CRIME,
  crimeNow,
  died,
  downed,
  later,
  note,
  show,
  toCells,
} from "./state";
import { cellSpot, freeSpot } from "./station";

let hurtAt = 0;
const helpless = () => CRIME.dead > Date.now() || CRIME.downed > Date.now();

function dies(by: string) {
  beaten(0);
  const { purse } = crimeNow();
  const sum = deathTakes(purse);
  died(by, sum, DOWN_S);
  CRIME.heat = 0;
  HORSE.lent = false;
  show({ health: 0, purse: purse - sum });
  later(DOWN_S, () => {
    show({ health: HEALTH });
    requestWarp(homeStart());
  });
}

function jailed() {
  const seconds = cellSeconds(CRIME.heat);
  CRIME.heat = 0;
  HORSE.lent = false;
  const { kit } = crimeNow();
  downed(CARRIED_S);
  if (armed(kit)) {
    show({ kit: disarmed(kit) });
    note("The watch has taken your weapons");
  }
  later(CARRIED_S, () => {
    const cell = cellSpot(0);
    if (cell) requestWarp(cell);
    show({ health: COMES_ROUND });
    toCells(seconds);
    later(seconds, () => {
      const out = freeSpot();
      if (out) requestWarp(out);
      toCells(0);
      note("Time served: you are free");
    });
  });
}

/** A passer-by's blow lands on a visitor. */
export function hurtVisitor(by: string, times = 1) {
  if (helpless()) return;
  hurtAt = Date.now();
  const { health, kit } = crimeNow();
  const left = Math.max(0, health - softened(kit, STRANGER_BLOW * times));
  show({ health: left });
  if (left === 0) dies(by);
}

/** The watch's: how far it goes depends on how much they are wanted. */
export function beatVisitor(times = 1) {
  if (helpless() || CRIME.beaten > 0 || CRIME.heat <= 0) return;
  hurtAt = Date.now();
  const law = justice(CRIME.heat);
  const { health, kit } = crimeNow();
  const least = law === "beating" ? Math.min(health, BEATEN_TO) : 0;
  const left = Math.max(least, health - softened(kit, WATCH_BLOW * times));
  show({ health: left });
  if (law === "beating") {
    if (left > BEATEN_TO) return;
    CRIME.heat = 0;
    HORSE.lent = false;
    beaten(BLEEDS_S);
  } else if (left > 0) return;
  else if (law === "jail") jailed();
  else dies("The city watch");
}

/** A visitor's wounds, a moment on: what the server does for a life. */
export function heal(dt: number, still: boolean) {
  const { health } = crimeNow();
  if (helpless()) return;
  const now = Date.now();
  if (CRIME.beaten > 0) {
    if (still && now - Math.max(hurtAt, CRIME.struckAt) > 900)
      show({ health: Math.min(HEALTH, health + RECOVERS * dt) });
    if (crimeNow().health >= SAFE) {
      hurtAt = now;
      beaten(0);
    } else if (now > CRIME.beaten) dies("Your wounds");
    return;
  }
  if (health >= HEALTH || now - hurtAt < HEAL_AFTER_S * 1000) return;
  show({ health: Math.min(HEALTH, health + HEALS * dt) });
}

/** At the armourer's, or with what is in the bag. */
export function visitorDeal(
  does:
    | { type: "buy" | "sell"; item: ItemId }
    | { type: "wield"; item: WeaponId | null }
    | { type: "bandage" },
) {
  if (helpless()) return;
  const { kit, purse, health } = crimeNow();
  const deal =
    does.type === "buy"
      ? buy(kit, purse, does.item)
      : does.type === "sell"
        ? sell(kit, does.item)
        : does.type === "wield"
          ? wield(kit, does.item)
          : bindUp(kit);
  if (!deal.ok) return note(deal.reason);
  show({ kit: deal.kit, purse: purse - deal.cost });
  if (does.type === "bandage")
    show({ health: Math.min(HEALTH, health + BANDAGE_HEALS) });
  if (does.type === "buy") note(`${ITEMS[does.item].name}: yours`);
}
