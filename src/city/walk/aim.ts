/** Pointing a body's bones by hand, after its clips have played. */
import { type Object3D, Quaternion, Vector3 } from "three";

const p0 = new Vector3();
const p1 = new Vector3();
const want = new Vector3();
const turn = new Quaternion();
const none = new Quaternion();
const own = new Quaternion();
const above = new Quaternion();

/** Swing a bone so it points at `dir` (in the body's frame), by share `k`. */
export function aim(
  b: { model: Object3D; bone: Record<string, Object3D> },
  bone: string,
  child: string,
  dir: readonly [number, number, number],
  k: number,
) {
  const o = b.bone[bone];
  if (k < 0.001 || !o?.parent) return;
  o.updateWorldMatrix(true, true);
  o.getWorldPosition(p0);
  b.bone[child].getWorldPosition(p1).sub(p0).normalize();
  b.model.getWorldQuaternion(turn);
  want
    .set(...dir)
    .normalize()
    .applyQuaternion(turn);
  turn.setFromUnitVectors(p1, want);
  none.identity().slerp(turn, k);
  o.getWorldQuaternion(own).premultiply(none);
  o.parent.getWorldQuaternion(above).invert();
  o.quaternion.copy(above.multiply(own));
  o.updateMatrixWorld(true);
}
