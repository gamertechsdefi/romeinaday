/** Skiffs in use, by whose they are: written by the walker and by what draws
 * the other players, drawn by Landings.tsx. */
export type Afloat = {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** The oar's round; null when nobody is at it. */
  oar: number | null;
};
export const FLEET = new Map<string, Afloat>();
