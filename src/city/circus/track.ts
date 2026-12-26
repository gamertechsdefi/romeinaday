/**
 * The boards of the Circus Maximus: panels along both faces of the central
 * barrier, standing before the stone like those round a football pitch, and
 * the results board on the podium across from the finish. All show the same
 * advertiser. No three.js; the circus's own frame (landmarks/circusPlan.ts).
 */
import type { AdSize } from "../artifact/plan";
import { SPINA, TRACK, TRACK_Y } from "../landmarks/circusPlan";
import { CIRCUS_AT, circusToLocal, circusToWorld, FINISH_X } from "./place";

export const TRACK_SLOT: { id: string; size: AdSize } = {
  id: "circus-track",
  size: "8x1",
};

/** Each panel, metres (8:1), and how far off the stone its face is. */
export const PANEL = { w: 16, h: 2, out: 0.25 };
export const PANEL_Y = TRACK_Y + 0.2;
const COUNT = 18;
const GAP = (SPINA.length - 1 - COUNT * PANEL.w) / (COUNT - 1);
/** The middle of each, along the barrier. */
export const PANELS = Array.from(
  { length: COUNT },
  (_, i) => SPINA.x + (i - (COUNT - 1) / 2) * (PANEL.w + GAP),
);
/** The barrier's two faces, along z. */
export const SIDES = [-1, 1] as const;
/** How far from the line of the barrier the pictures are. */
export const FACE = SPINA.width / 2 + PANEL.out;

/** The results over the advertiser's strip, facing the seats by the finish. */
export const RESULTS = {
  w: 28,
  /** The results' height, and the strip's. */
  h: 11,
  strip: 3.5,
  // Past the line: the view from the seats turns with the race, and so has it
  // behind the teams as they finish.
  x: FINISH_X + 25,
  z: -TRACK.width / 2 - 0.9,
  /** Its lower edge, and the podium its posts stand on. */
  y: 4.6,
  foot: 3.5,
  deep: 0.4,
};
const TOP = RESULTS.y + RESULTS.strip + RESULTS.h;

/** Nobody sits right behind the results board: they would see only it. */
export const behindBoard = (x: number, y: number, z: number) =>
  z < 0 && Math.abs(x - RESULTS.x) < RESULTS.w / 2 + 0.5 && y < TOP - 3;

/** Close before a panel, on the track, a point of the city. */
export function onBarrier(x: number, z: number) {
  const [lx, lz] = circusToLocal(x, z);
  const out = Math.abs(lz) - FACE;
  return (
    out > 0 && out < 2.4 && PANELS.some((p) => Math.abs(lx - p) < PANEL.w / 2)
  );
}

/** The boards as solid boxes in the city, for the walker. */
export function trackBlocks() {
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const [wx, wz] = circusToWorld(x, z);
    return {
      at: { x: wx, y: CIRCUS_AT.y + y, z: wz, yaw: -CIRCUS_AT.rot },
      size: { w, h, d },
    };
  };
  return [
    ...SIDES.flatMap((side) =>
      PANELS.map((x) =>
        box(
          x,
          TRACK_Y,
          side * (FACE - PANEL.out / 2),
          PANEL.w,
          PANEL_Y + PANEL.h - TRACK_Y,
          PANEL.out,
        ),
      ),
    ),
    box(
      RESULTS.x,
      RESULTS.foot,
      RESULTS.z,
      RESULTS.w,
      TOP - RESULTS.foot,
      RESULTS.deep,
    ),
  ];
}
