import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  type Color,
  InstancedMesh,
  type Material,
  Object3D,
} from "three";

/**
 * A unit box standing on y = 0, with vertex colours darkening towards the
 * base: a cheap stand-in for ambient occlusion where walls meet the street.
 */
export function standingBox(base = 0.7) {
  const g = new BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = base + (1 - base) * pos.getY(i);
    colors[i * 3] = k;
    colors[i * 3 + 1] = k;
    colors[i * 3 + 2] = k;
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
}

/**
 * A hipped roof over a unit square footprint, eaves at y = 0, ridge at y = 1
 * running along x.
 */
export function hipRoof() {
  const A = [-0.5, 0, -0.5];
  const B = [0.5, 0, -0.5];
  const C = [0.5, 0, 0.5];
  const D = [-0.5, 0, 0.5];
  const R1 = [-0.3, 1, 0];
  const R2 = [0.3, 1, 0];
  const tris = [D, C, R2, D, R2, R1, B, A, R1, B, R1, R2, C, B, R2, A, D, R1];
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(tris.flat()), 3),
  );
  g.computeVertexNormals();
  return g;
}

const dummy = new Object3D();

/**
 * Build an InstancedMesh for `items`, letting `place` set each instance's
 * transform (on a scratch Object3D) and colour.
 */
export function instanced<T>(
  geometry: BufferGeometry,
  material: Material,
  items: readonly T[],
  place: (item: T, o: Object3D, color: Color, index: number) => void,
  color: Color,
) {
  const mesh = new InstancedMesh(geometry, material, Math.max(1, items.length));
  mesh.count = items.length;
  for (let i = 0; i < items.length; i++) {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    place(items[i], dummy, color, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
