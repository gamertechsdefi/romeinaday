/**
 * The emperor's box at the games: a tribunal of marble hung with purple, a
 * canopy on gold columns, and streamers in the colours of his hat, so that
 * the eye finds him from across the arena. Its own frame: the middle of the
 * front edge at the origin, on the floor of the box, +z out over the sand.
 *
 * In the Colosseum it is where the emperor's was, on the podium at the
 * north end of the short axis. At the Circus his seat (the pulvinar) was on
 * the Palatine side, by the finish; here it is by the finish on the side
 * the players sit, or they would hardly see him.
 */
import {
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { eagle } from "./body";
import { Clay, type P } from "./clay";

export const BOX = { half: 4.6, deep: 5 };
/** Larger than life, as emperors were shown; and to be seen from afar. */
export const GRAND = 1.5;
/** Where the throne stands. */
export const THRONE = { y: 0.7, z: -1.75 };

const MARBLE = "#ece5d6";
const PALE = "#d8cdb8";
const GILT = "#d9a326";
const PURPLE = "#5b1c73";
const DEEP = "#43125a";

function hanging() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = PURPLE;
    g.fillRect(0, 0, 1024, 256);
    // Folds.
    for (let x = 0; x < 1024; x += 64) {
      g.fillStyle = "rgba(20,2,30,0.22)";
      g.fillRect(x + 38, 0, 26, 256);
    }
    g.fillStyle = GILT;
    g.fillRect(0, 0, 1024, 14);
    g.fillRect(0, 222, 1024, 12);
    for (let x = 0; x < 1024; x += 16) g.fillRect(x, 234, 8, 22);
    g.textAlign = "center";
    g.fillStyle = "#f7cf57";
    g.font = "700 122px Georgia, 'Times New Roman', serif";
    g.fillText("IMP · XEVS · AVG", 512, 162, 960);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** `foot`: how far below its floor the box reaches down. */
export function makeBox(foot: number) {
  const { half, deep } = BOX;
  const clay = new Clay();
  // The tribunal, with a kerb along the front, open enough to see him over.
  clay.box(0, -foot, -deep / 2, half * 2, foot, deep, MARBLE);
  clay.box(0, -0.12, 0.05, half * 2 + 0.3, 0.2, 0.3, GILT);
  clay.box(0, 0, -1.85, 3.4, 0.35, 2.9, PALE);
  clay.box(0, 0.35, -1.95, 2.5, 0.35, 2.3, MARBLE);
  // Columns, and the canopy over them.
  const top = 4.9;
  for (const x of [-half + 0.3, half - 0.3])
    for (const z of [-0.35, -deep + 0.4]) {
      clay.box(x, 0, z, 0.5, 0.25, 0.5, MARBLE);
      clay.tube(
        [
          [x, 0.25, z],
          [x, top, z],
        ],
        0.14,
        GILT,
        8,
      );
      clay.box(x, top - 0.25, z, 0.46, 0.25, 0.46, GILT);
    }
  clay.box(0, top, -deep / 2, half * 2 + 0.4, 0.28, deep + 0.4, GILT);
  const l = half + 0.2;
  const [f, b] = [0.2, -deep - 0.2];
  const e = top + 0.28;
  const peak = e + 1.35;
  const p = (x: number, y: number, z: number): P => [x, y, z];
  clay.quad(p(-l, e, f), p(0, peak, f), p(0, peak, b), p(-l, e, b), DEEP);
  clay.quad(p(-l, e, b), p(0, peak, b), p(0, peak, f), p(-l, e, f), DEEP);
  clay.quad(p(l, e, b), p(0, peak, b), p(0, peak, f), p(l, e, f), PURPLE);
  clay.quad(p(l, e, f), p(0, peak, f), p(0, peak, b), p(l, e, b), PURPLE);
  clay.tri(p(-l, e, f), p(l, e, f), p(0, peak, f), PURPLE);
  clay.tri(p(l, e, b), p(-l, e, b), p(0, peak, b), DEEP);
  eagle(clay, 0, peak - 0.05, f - 0.1, 0.62);
  // A valance of purple points along the front.
  const points = 14;
  for (let i = 0; i < points; i++) {
    const x0 = -l + (2 * l * i) / points;
    const x1 = -l + (2 * l * (i + 1)) / points;
    const c = i % 2 ? PURPLE : GILT;
    clay.tri(p(x0, top, f), p((x0 + x1) / 2, top - 0.42, f), p(x1, top, f), c);
    clay.tri(p(x1, top, f), p((x0 + x1) / 2, top - 0.42, f), p(x0, top, f), c);
  }
  // Curtain behind, which his face stands out against.
  clay.box(0, 0, -deep + 0.35, half * 2 - 0.9, top - 0.1, 0.08, DEEP);
  // Streamers either side: green, gold and red.
  for (const s of [-1, 1]) {
    const x = s * (half + 0.55);
    clay.tube(
      [
        [x, -foot, 0],
        [x, 6.6, 0],
      ],
      0.06,
      GILT,
      6,
    );
    ["#00a651", "#ffc600", "#e3202b"].forEach((c, i) => {
      clay.box(x, 5.35 - i * 1.0, 0.09, 1, 1, 0.04, c);
    });
    clay.box(x, 6.35, 0.05, 1.2, 0.09, 0.09, GILT);
  }

  const stone = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  const text = hanging();
  const cloth = new MeshLambertMaterial({ map: text });
  const body = new Mesh(clay.geometry(true), stone);
  body.castShadow = true;
  body.receiveShadow = true;
  const drape = new Mesh(new PlaneGeometry(half * 2 - 0.4, 2.1), cloth);
  drape.position.set(0, -1.18, 0.24);
  const root = new Group().add(body, drape);
  return {
    root,
    dispose() {
      body.geometry.dispose();
      drape.geometry.dispose();
      for (const x of [stone, cloth, text]) x.dispose();
    },
  };
}
