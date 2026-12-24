/** What a hand can hold in a fight, built of a few plain shapes. */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import type { WeaponId } from "../crime/kit";

const LEATHER = new MeshStandardMaterial({ color: "#4a3323", roughness: 0.75 });
const IRON = new MeshStandardMaterial({
  color: "#b9bcbd",
  roughness: 0.35,
  metalness: 0.7,
});
const BRASS = new MeshStandardMaterial({
  color: "#a8843c",
  roughness: 0.4,
  metalness: 0.6,
});
const CUDGEL = new CylinderGeometry(0.026, 0.018, 0.6, 7)
  .rotateX(Math.PI / 2)
  .translate(0, 0, 0.2);
const GRIP = new CylinderGeometry(0.016, 0.016, 0.12, 7).rotateX(Math.PI / 2);
const KNOB = new SphereGeometry(0.026, 8, 6).translate(0, 0, -0.075);
const CROSS = new BoxGeometry(0.03, 0.1, 0.025).translate(0, 0, 0.07);
/** A blade of length 1, brought to a point. */
const BLADE = new CylinderGeometry(0.001, 0.026, 1, 4)
  .scale(0.3, 1, 1)
  .rotateX(Math.PI / 2)
  .translate(0, 0, 0.5);

/** Held at its origin, pointing along +z. */
export function weapon(id: WeaponId) {
  const g = new Group();
  if (id === "cudgel") {
    g.add(new Mesh(CUDGEL, LEATHER));
    return g;
  }
  const blade = new Mesh(BLADE, IRON);
  blade.position.z = 0.08;
  blade.scale.z = id === "sword" ? 0.66 : 0.26;
  g.add(new Mesh(GRIP, LEATHER), new Mesh(KNOB, BRASS), blade);
  g.add(new Mesh(CROSS, BRASS));
  return g;
}
