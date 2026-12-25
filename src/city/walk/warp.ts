/**
 * A request to put the player somewhere else at once (an exhibit in the
 * museum, the way back to it), taken by the walker on its next frame. A
 * life's journeys go through the server instead (life/store.ts teleport).
 */
/** `y`, if given, is a height just above the floor to land on (see physics warp). */
type At = { x: number; z: number; yaw: number; y?: number };

let pending: At | null = null;

export function requestWarp(at: At) {
  pending = at;
}

export function takeWarp(): At | null {
  const at = pending;
  pending = null;
  return at;
}

if (process.env.NODE_ENV !== "production" && typeof window !== "undefined")
  (window as unknown as { __warp: unknown }).__warp = requestWarp;
