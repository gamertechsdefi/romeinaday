/**
 * What E does in the museum: at an exhibit, go out to its monument (by the
 * server's travel in a life, or straight there when only walking); at a
 * placement, open the advertiser's link, or the link to book an empty one.
 */
import { onWall, WALL_SLOT } from "../arena/wall";
import { onBarrier, TRACK_SLOT } from "../circus/track";
import { BANNER_Z, BANNERS, toLocal as toStreet } from "../homes/plan";
import { getLife, lifeActions } from "../life/store";
import { cityStop } from "../life/travel";
import { EMPEROR } from "../names";
import { requestWarp } from "../walk/warp";
import { guide } from "../xeus/guide";
import { HOST } from "../xeus/state";
import { ads, onAir } from "./ads";
import { HOARDING_SIZE, hoardingAt } from "./hoardings";
import {
  AD_SIZES,
  AD_SLOTS,
  type AdSize,
  EXHIBITS,
  HALL_X,
  HALL_Z,
  toLocal,
} from "./plan";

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

/** At a placement, wherever it hangs: its advertiser's link, if any. */
function placementDo(id: string, of: AdSize): MuseumDo | null {
  const c = onAir(id);
  if (c?.href) {
    const href = c.href;
    return {
      hint: `E · Visit ${c.sponsor ?? "the advertiser"}`,
      run: () => open(href),
    };
  }
  if (c) return null;
  const contact = ads().contact;
  const { label } = AD_SIZES[of];
  return {
    hint: contact
      ? `E · Advertise here (${label})`
      : `Advertising space · ${label}`,
    run: contact ? () => open(contact) : null,
  };
}

/** The same before the banners on New Street, in the arenas and about the city. */
export function bannerAt(x: number, z: number): MuseumDo | null {
  const arena = onWall(x, z) ? WALL_SLOT : onBarrier(x, z) ? TRACK_SLOT : null;
  const street = hoardingAt(x, z);
  const board = arena ?? (street && { id: street.slot, size: HOARDING_SIZE });
  if (board) {
    // An empty one there says nothing: it is a poster, not a frame.
    const what = placementDo(board.id, board.size);
    return what?.run ? what : null;
  }
  const p = toStreet(x, z);
  const out = BANNER_Z - p.z;
  if (out < 0.3 || out > 6.5) return null;
  const s = BANNERS.find((k) => Math.abs(p.x - k.x) < k.w / 2);
  return s ? placementDo(s.id, s.size) : null;
}

export function museumAt(x: number, z: number): MuseumDo | null {
  const p = toLocal(x, z);
  if (Math.abs(p.x) > HALL_X + 0.5 || Math.abs(p.z) > HALL_Z + 0.5) return null;
  if (Math.hypot(p.x - HOST.x, p.z - HOST.z) < HOST.reach)
    return {
      hint: `E · Speak with ${EMPEROR}`,
      run: () => guide.ask(true),
    };
  for (const e of EXHIBITS) {
    if (Math.hypot(p.x - e.x, p.z - e.z) < 1.9)
      return { hint: `E · Go to ${e.name}`, run: () => goTo(e.to) };
  }
  for (const s of AD_SLOTS) {
    const size = AD_SIZES[s.size];
    // In front of it: up to a few metres out from the wall, and not past its sides.
    const out = (p.x - s.x) * s.nx + (p.z - s.z) * s.nz;
    const across = Math.abs((p.x - s.x) * s.nz - (p.z - s.z) * s.nx);
    if (out < 0.3 || out > 3.5 + size.w * 0.15 || across > size.w / 2 + 0.4)
      continue;
    return placementDo(s.id, s.size);
  }
  return null;
}
