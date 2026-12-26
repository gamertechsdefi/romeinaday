/**
 * The places with something to watch. In each the player sits alone among a
 * crowd that is only drawn; the game server hides players from each other
 * there and sends only how many are in. No three.js: the server uses this.
 */
import {
  byCircus,
  fromCircus,
  goodCircusSeat,
  inCircus,
  outsideCircus,
} from "../circus/place";
import type { Seat } from "../walk/seats";
import { fromArena, goodSeat, inArena, outsideArena } from "./place";

export type VenueId = "colosseum" | "circus";
export type Venue = {
  id: VenueId;
  /** Within its walls. */
  inside: (x: number, z: number) => boolean;
  /** Inside, or by the door: can be shown to a seat. */
  by: (x: number, z: number) => boolean;
  /** Metres away, more or less; 0 or less is inside. */
  away: (x: number, z: number) => number;
  seat: (pick: number) => { seat: Seat; stand: [number, number, number] };
  /** Outside again, by its door. */
  out: () => { x: number; z: number; yaw: number };
};

export const VENUES: readonly Venue[] = [
  {
    id: "colosseum",
    inside: inArena,
    by: inArena,
    away: (x, z) => fromArena(x, z) - 90,
    seat: goodSeat,
    out: outsideArena,
  },
  {
    id: "circus",
    inside: inCircus,
    by: byCircus,
    away: fromCircus,
    seat: goodCircusSeat,
    out: outsideCircus,
  },
];

export const venueIn = (x: number, z: number) =>
  VENUES.find((v) => v.inside(x, z)) ?? null;
/** The one whose seats or doors these are, a little wider: for the way in and
 * out, which is taken at one step. */
export const venueAbout = (x: number, z: number) =>
  VENUES.find((v) => v.away(x, z) < 30) ?? null;
export const venueBy = (x: number, z: number) =>
  VENUES.find((v) => v.by(x, z)) ?? null;
