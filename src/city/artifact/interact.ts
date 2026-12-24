/**
 * What E does in the museum: at an exhibit, go out to its monument (by the
 * server's travel in a life, or straight there when only walking); at a
 * placement, open the advertiser's link, or the link to book an empty one.
 */
import { getLife, lifeActions } from "../life/store";
import { cityStop } from "../life/travel";
import { requestWarp } from "../walk/warp";
import { guide } from "../xeus/guide";
import { HOST } from "../xeus/state";
import { ads } from "./ads";
import { AD_SIZES, AD_SLOTS, EXHIBITS, HALL_X, HALL_Z, toLocal } from "./plan";

export type MuseumDo = { hint: string; run: (() => void) | null };

/** Go to a destination: a journey in a life, a step through the door otherwise. */
export function goTo(to: string) {
  const { living } = getLife();
  if (living) {
    lifeActions.travel(to, "foot");
    return;
  }
  const d = cityStop(to);
  if (d) requestWarp({ x: d.x, z: d.z, yaw: d.yaw });
}

function open(href: string) {
  window.open(href, "_blank", "noopener,noreferrer");
}

export function museumAt(x: number, z: number): MuseumDo | null {
  const p = toLocal(x, z);
  if (Math.abs(p.x) > HALL_X + 0.5 || Math.abs(p.z) > HALL_Z + 0.5) return null;
  if (Math.hypot(p.x - HOST.x, p.z - HOST.z) < HOST.reach)
    return {
      hint: "E · Speak with Xeus Augustus",
      run: () => guide.ask(true),
    };
  for (const e of EXHIBITS) {
    if (Math.hypot(p.x - e.x, p.z - e.z) < 1.9)
      return { hint: `E · Go to ${e.name}`, run: () => goTo(e.to) };
  }
  const book = ads();
  for (const s of AD_SLOTS) {
    const size = AD_SIZES[s.size];
    // In front of it: up to a few metres out from the wall, and not past its sides.
    const out = (p.x - s.x) * s.nx + (p.z - s.z) * s.nz;
    const across = Math.abs((p.x - s.x) * s.nz - (p.z - s.z) * s.nx);
    if (out < 0.3 || out > 3.5 + size.w * 0.15 || across > size.w / 2 + 0.4)
      continue;
    const c = book.slots[s.id];
    if (c?.href) {
      const href = c.href;
      return {
        hint: `E · Visit ${c.sponsor ?? "the advertiser"}`,
        run: () => open(href),
      };
    }
    if (c) return null;
    const contact = book.contact;
    return {
      hint: contact
        ? `E · Advertise here (${size.label})`
        : `Advertising space · ${size.label}`,
      run: contact ? () => open(contact) : null,
    };
  }
  return null;
}
