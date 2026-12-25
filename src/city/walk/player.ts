/**
 * Where the player is, shared with the rest of the scene without React: the
 * light fits its shadows around them, and the sky camera comes back up over
 * the spot where they stopped walking. Written every frame while walking.
 */

/** Sacred Way, on the Colosseum's plaza, looking down towards the Forum. */
export const SPAWN = { x: 469, z: 206 };

export const PLAYER = {
  x: SPAWN.x,
  y: 0,
  z: SPAWN.z,
  /** Which way the player faces, radians: 0 looks along +z (south). */
  yaw: 0,
  /** Where the camera looks from, and at. */
  eye: [0, 0, 0] as [number, number, number],
  look: [0, 0, 0] as [number, number, number],
  /** Metres of air under them, in the balloon; 0 otherwise. */
  aloft: 0,
  /** Whether the player has walked at all this visit. */
  placed: false,
  /**
   * Where to stand when the walk begins, if not on the highest surface: a
   * height just above a floor under a roof (the museum's hall). Used once.
   */
  standFrom: null as number | null,
};
