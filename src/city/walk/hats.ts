import {
  DoubleSide,
  LatheGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
} from "three";

/** A felt cap (pileus) and a straw hat, for some of the men; `up` from the head bone. */
export const HATS = [
  {
    geometry: new SphereGeometry(0.119, 16, 8, 0, Math.PI * 2, 0, 1.55).scale(
      0.95,
      1.12,
      1.12,
    ),
    material: new MeshStandardMaterial({ color: "#8a765a", roughness: 1 }),
    up: 0.098,
  },
  {
    geometry: new LatheGeometry(
      [
        [0.24, -0.03],
        [0.18, 0],
        [0.125, 0.012],
        [0.105, 0.085],
        [0.05, 0.11],
        [0, 0.112],
      ].map(([x, y]) => new Vector2(x, y)),
      18,
    ),
    material: new MeshStandardMaterial({
      color: "#c7a564",
      roughness: 0.95,
      side: DoubleSide,
    }),
    up: 0.172,
  },
];
