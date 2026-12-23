/**
 * What the player collides with. Rather than keeping a second, hand-made
 * collision model of the city, any mesh flagged here is turned into collision
 * from its own triangles (see physics.ts): the ground, the roads and bridges,
 * the walls, the houses and the monuments. What you see is what you bump into.
 */
import type { Object3D } from "three";

/** Flag a mesh (or every mesh under a group) as something to collide with. */
export function markSolid(object: Object3D, solid = true) {
  object.userData.solid = solid;
  return object;
}

export function isSolid(object: Object3D) {
  return object.userData.solid === true;
}
