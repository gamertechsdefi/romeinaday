/** A besom: twigs tied to a stick, standing on its twigs. */
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial } from "three";

const WOOD = new MeshStandardMaterial({ color: "#7a5232", roughness: 0.85 });
const TWIGS = new MeshStandardMaterial({ color: "#a98a4c", roughness: 1 });
const CORD = new MeshStandardMaterial({ color: "#8c2f2b", roughness: 1 });

export function makeBroom() {
  const g = new Group();
  const part = (
    top: number,
    foot: number,
    long: number,
    y: number,
    m: MeshStandardMaterial,
    flat: number,
  ) => {
    const o = new Mesh(new CylinderGeometry(top, foot, long, 10), m);
    o.position.y = y;
    o.scale.z = flat;
    o.castShadow = true;
    g.add(o);
  };
  part(0.014, 0.016, 1.25, 0.9, WOOD, 1);
  part(0.035, 0.13, 0.42, 0.2, TWIGS, 0.5);
  part(0.045, 0.052, 0.05, 0.36, CORD, 0.7);
  return g;
}
