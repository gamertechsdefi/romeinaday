/**
 * Working clay out of the character files: `settle` brings every mesh of a
 * body into plain metres on one shared skeleton, `bend` pushes a mesh's points
 * about, and `remould` does it to a whole body, bones and all. Faces
 * (faces.ts), hair (hair.ts) and children (child.ts) are made with these, in
 * the browser, so that a city of different people needs only two files.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  type Object3D,
  Skeleton,
  type SkinnedMesh,
  Vector3,
} from "three";

/** Moves a point, in place; false if it leaves it where it is. */
export type Warp = (p: Vector3, i: number) => boolean;

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function skinned(scene: Object3D) {
  const out: SkinnedMesh[] = [];
  scene.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
  });
  return out;
}

/** A geometry with other points and normals, sharing all the rest. */
function withPoints(
  g: BufferGeometry,
  position: Float32Array,
  normal: Float32Array,
) {
  const out = new BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes))
    if (name !== "position" && name !== "normal") out.setAttribute(name, a);
  out.setAttribute("position", new BufferAttribute(position, 3));
  out.setAttribute("normal", new BufferAttribute(normal, 3));
  out.setIndex(g.index);
  return out;
}

/**
 * Every skinned mesh in metres, as it stands in its rest pose, and all on one
 * skeleton (they come packed small, each on its own). Alters `scene`.
 */
export function settle(scene: Object3D) {
  scene.updateMatrixWorld(true);
  const meshes = skinned(scene);
  const bones = meshes[0].skeleton.bones;
  const one = new Skeleton(
    bones,
    bones.map((b) => b.matrixWorld.clone().invert()),
  );
  const m = new Matrix4();
  const p = new Vector3();
  for (const mesh of meshes) {
    const { position: from, normal: nap } = mesh.geometry.attributes;
    m.multiplyMatrices(
      mesh.skeleton.bones[0].matrixWorld,
      mesh.skeleton.boneInverses[0],
    ).multiply(mesh.bindMatrix);
    const position = new Float32Array(from.count * 3);
    const normal = new Float32Array(from.count * 3);
    for (let i = 0; i < from.count; i++) {
      p.fromBufferAttribute(from, i)
        .applyMatrix4(m)
        .toArray(position, i * 3);
      p.fromBufferAttribute(nap, i)
        .transformDirection(m)
        .toArray(normal, i * 3);
    }
    mesh.geometry = withPoints(mesh.geometry, position, normal);
    mesh.bind(one, new Matrix4());
  }
  return one;
}

const EPS = 4e-4;
/** A copy of `g` with its points moved, and its normals turned to match. */
export function bend(g: BufferGeometry, warp: Warp) {
  const position = Float32Array.from(g.attributes.position.array);
  const normal = Float32Array.from(g.attributes.normal.array);
  const p = new Vector3();
  const n = new Vector3();
  const q = [new Vector3(), new Vector3(), new Vector3()];
  const c = new Vector3();
  for (let i = 0; i < position.length / 3; i++) {
    const k = i * 3;
    p.fromArray(position, k);
    if (!warp(p, i)) continue;
    // How the space about it is stretched, by where three neighbours go.
    for (let a = 0; a < 3; a++) {
      q[a].fromArray(position, k);
      q[a].setComponent(a, q[a].getComponent(a) + EPS);
      warp(q[a], i);
      q[a].sub(p);
    }
    n.fromArray(normal, k);
    const [nx, ny, nz] = [n.x, n.y, n.z];
    n.copy(c.crossVectors(q[1], q[2])).multiplyScalar(nx);
    n.addScaledVector(c.crossVectors(q[2], q[0]), ny);
    n.addScaledVector(c.crossVectors(q[0], q[1]), nz);
    n.normalize().toArray(normal, k);
    p.toArray(position, k);
  }
  return withPoints(g, position, normal);
}

/** How far each point of a mesh goes with one bone, 0..1. */
export function shareOf(g: BufferGeometry, bone: number) {
  const { skinIndex, skinWeight } = g.attributes;
  const out = new Float32Array(skinIndex.count);
  for (let i = 0; i < out.length; i++)
    for (let k = 0; k < 4; k++)
      if (skinIndex.getComponent(i, k) === bone)
        out[i] += skinWeight.getComponent(i, k);
  return out;
}

/**
 * A settled body in other proportions. `warp` is given each point and how far
 * it belongs to the head, 0..1; the bones are moved with the flesh.
 */
export function remould(
  scene: Object3D,
  warp: (p: Vector3, head: number) => void,
) {
  const meshes = skinned(scene);
  const { bones } = meshes[0].skeleton;
  const head = bones.findIndex((b) => b.name === "Head");
  for (const mesh of meshes) {
    const share = shareOf(mesh.geometry, head);
    mesh.geometry = bend(mesh.geometry, (p, i) => {
      warp(p, share[i]);
      return true;
    });
  }
  scene.updateMatrixWorld(true);
  const to = new Map(
    bones.map((b) => {
      const p = new Vector3().setFromMatrixPosition(b.matrixWorld);
      warp(p, b.name === "Head" ? 1 : 0);
      return [b, p] as const;
    }),
  );
  // Parents come before their children.
  scene.traverse((o) => {
    const p = to.get(o as (typeof bones)[number]);
    if (!p || !o.parent) return;
    o.position.copy(o.parent.worldToLocal(p));
    o.updateMatrixWorld(true);
  });
  const one = new Skeleton(
    bones,
    bones.map((b) => b.matrixWorld.clone().invert()),
  );
  for (const mesh of meshes) mesh.bind(one, new Matrix4());
}

/** A new mesh's points all riding one bone. */
export function ride(g: BufferGeometry, bone: number) {
  const n = g.attributes.position.count;
  const index = new Uint8Array(n * 4);
  const weight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    index[i * 4] = bone;
    weight[i * 4] = 1;
  }
  g.setAttribute("skinIndex", new BufferAttribute(index, 4));
  g.setAttribute("skinWeight", new BufferAttribute(weight, 4));
  return g;
}
