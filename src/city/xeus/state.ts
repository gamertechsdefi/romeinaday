/**
 * Where Xeus is and what he is doing, for the camera and the hints. Written
 * by Emperor.tsx, read by the walker. No three.js.
 */
export const XEUS = {
  /**
   * All eyes on his box: where the camera should stand and look for as long
   * as this is on, for whoever watches from a seat.
   */
  look: false,
  eye: [0, 0, 0] as [number, number, number],
  at: [0, 0, 0] as [number, number, number],
};

/** Where he stands in the museum (artifact/plan.ts), and how near is near. */
export const HOST = { x: 1.5, z: 3, reach: 3.7 };
