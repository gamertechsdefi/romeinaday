import { type Object3D, Vector3 } from "three";

/** Put `thing` at `offset` from `bone`'s rest place, in the body's own frame, and let it ride the bone. */
export function carry(
  model: Object3D,
  bone: string,
  thing: Object3D,
  offset: Vector3,
) {
  const b = model.getObjectByName(bone);
  if (!b) return;
  model.updateMatrixWorld(true);
  const at = model.worldToLocal(b.getWorldPosition(new Vector3()));
  model.add(thing);
  thing.position.copy(at).add(offset);
  thing.updateMatrixWorld(true);
  b.attach(thing);
}
