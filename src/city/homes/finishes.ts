/**
 * What the walls and the floor of the player's room look like, at each step
 * up (rules.ts ROOMS): painted on canvases, so nothing is downloaded.
 */
import type { CanvasTexture } from "three";
import { canvasTexture } from "../artifact/boards";
import { mulberry32 } from "../lib/geo";

type G = CanvasRenderingContext2D;
type Rng = () => number;

/** Fine speckle and streaks over what is drawn, so it is not flat. */
function age(g: G, rng: Rng, w: number, h: number, n: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle =
      rng() < 0.5 ? "rgba(60,40,20,0.05)" : "rgba(255,250,235,0.06)";
    const r = 2 + rng() * 26;
    g.beginPath();
    g.ellipse(rng() * w, rng() * h, r, r * (0.3 + rng()), rng() * 3, 0, 7);
    g.fill();
  }
}

/** Marble: a ground, and veins wandering over it. */
function marble(
  g: G,
  rng: Rng,
  x: number,
  y: number,
  w: number,
  h: number,
  ground: string,
  vein: string,
  n = 7,
) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = ground;
  g.fillRect(x, y, w, h);
  g.strokeStyle = vein;
  for (let i = 0; i < n; i++) {
    g.lineWidth = 0.6 + rng() * 2;
    let px = x + rng() * w;
    let py = y - 4;
    g.beginPath();
    g.moveTo(px, py);
    while (py < y + h) {
      px += (rng() - 0.42) * 26;
      py += 6 + rng() * 14;
      g.lineTo(px, py);
    }
    g.stroke();
  }
  g.restore();
}

const W = 1024;
const H = 400;

const WALLS: ((g: G, rng: Rng) => void)[] = [
  // Rough plaster, stained by the floor, cracked.
  (g, rng) => {
    g.fillStyle = "#d8c9ab";
    g.fillRect(0, 0, W, H);
    const low = g.createLinearGradient(0, H * 0.6, 0, H);
    low.addColorStop(0, "rgba(120,92,60,0)");
    low.addColorStop(1, "rgba(120,92,60,0.45)");
    g.fillStyle = low;
    g.fillRect(0, 0, W, H);
    age(g, rng, W, H, 420);
    g.strokeStyle = "rgba(80,60,40,0.4)";
    g.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      let x = rng() * W;
      let y = rng() * 80;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 9; k++) {
        x += (rng() - 0.5) * 40;
        y += rng() * 26;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // Bare brick where some has come away.
    for (const [x, y] of [
      [180, 300],
      [760, 90],
    ]) {
      // A ragged edge, and the courses showing within it.
      g.save();
      g.beginPath();
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const r = 0.7 + rng() * 0.5;
        g.lineTo(x + Math.cos(a) * 58 * r, y + Math.sin(a) * 26 * r);
      }
      g.closePath();
      g.strokeStyle = "rgba(90,66,44,0.5)";
      g.lineWidth = 3;
      g.stroke();
      g.clip();
      g.fillStyle = "#b9a37f";
      g.fillRect(x - 80, y - 40, 160, 80);
      for (let row = -4; row < 5; row++)
        for (let k = -4; k < 4; k++) {
          g.fillStyle = ["#9c6a4e", "#a8755a", "#8f5f47"][
            Math.floor(rng() * 3)
          ];
          g.fillRect(x + k * 24 + (row % 2) * 12, y + row * 9, 21, 7);
        }
      g.restore();
    }
  },
  // Red and ochre panels, as in the houses at Pompeii.
  (g, rng) => {
    g.fillStyle = "#3a211b";
    g.fillRect(0, 0, W, H);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x = (i * W) / n + 9;
      const w = W / n - 18;
      g.fillStyle = i % 2 ? "#cf9a45" : "#9d3a28";
      g.fillRect(x, 62, w, 218);
      g.strokeStyle = i % 2 ? "#7a2a1c" : "#e9cf94";
      g.lineWidth = 2;
      g.strokeRect(x + 12, 74, w - 24, 194);
      // A little hanging garland in each.
      g.strokeStyle = "#4f6236";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x + 26, 92);
      g.quadraticCurveTo(x + w / 2, 142, x + w - 26, 92);
      g.stroke();
      g.fillStyle = "#e9cf94";
      g.beginPath();
      g.arc(x + w / 2, 186, 9, 0, 7);
      g.fill();
    }
    g.fillStyle = "#efe3c8";
    g.fillRect(0, 0, W, 48);
    g.fillStyle = "#9d3a28";
    g.fillRect(0, 48, W, 6);
    g.fillRect(0, 288, W, 5);
    for (let x = 0; x < W; x += 32) {
      g.fillStyle = "#cf9a45";
      g.beginPath();
      g.arc(x + 16, 26, 7, 0, 7);
      g.fill();
    }
    age(g, rng, W, H, 160);
  },
  // A garden painted all round, as in Livia's villa.
  (g, rng) => {
    const sky = g.createLinearGradient(0, 0, 0, 280);
    sky.addColorStop(0, "#7fb0bd");
    sky.addColorStop(1, "#c3d8cd");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < 130; i++) {
        const x = rng() * W;
        const top = 130 + layer * 42 - 74 * Math.abs(Math.sin(x / 88 + layer));
        const y = top + rng() * (300 - top);
        g.fillStyle = ["#7c9a6b", "#55793f", "#35552e"][layer];
        g.beginPath();
        g.ellipse(x, y, 13 + rng() * 14, 7 + rng() * 9, rng() * 3, 0, 7);
        g.fill();
      }
    // Quinces and pomegranates; roses; birds.
    for (let i = 0; i < 70; i++) {
      g.fillStyle = ["#e0b13c", "#c04a2c", "#e7b7b0"][i % 3];
      g.beginPath();
      g.arc(rng() * W, 110 + rng() * 170, 3 + rng() * 3, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 7; i++) {
      const x = 60 + i * 140 + rng() * 40;
      const y = 50 + rng() * 60;
      g.fillStyle = i % 2 ? "#6b4a36" : "#38566b";
      g.beginPath();
      g.ellipse(x, y, 10, 5, -0.3, 0, 7);
      g.fill();
      g.beginPath();
      g.moveTo(x - 3, y - 2);
      g.lineTo(x - 14, y - 15);
      g.lineTo(x + 6, y - 4);
      g.fill();
    }
    // A low trellis before it, over a dark foot.
    g.fillStyle = "#2a241f";
    g.fillRect(0, 316, W, H);
    g.strokeStyle = "#dcc48c";
    g.lineWidth = 3;
    g.strokeRect(-5, 276, W + 10, 40);
    for (let x = 0; x < W; x += 32) {
      g.beginPath();
      g.moveTo(x, 316);
      g.lineTo(x + 32, 276);
      g.moveTo(x, 276);
      g.lineTo(x + 32, 316);
      g.stroke();
    }
    g.fillStyle = "#9d3a28";
    g.fillRect(0, 0, W, 14);
    age(g, rng, W, H, 90);
  },
  // Sheets of coloured marble.
  (g, rng) => {
    marble(g, rng, 0, 0, W, H, "#efe9dd", "rgba(120,110,120,0.4)", 40);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = (i * W) / n + 22;
      const w = W / n - 44;
      const [ground, vein] =
        i % 2
          ? ["#5f7d68", "rgba(210,225,205,0.45)"]
          : ["#d9b264", "rgba(130,70,30,0.45)"];
      marble(g, rng, x, 54, w, 216, ground, vein, 9);
      g.strokeStyle = "#6e2d2a";
      g.lineWidth = 7;
      g.strokeRect(x, 54, w, 216);
      g.fillStyle = "#6e2d2a";
      g.beginPath();
      g.arc(x + w / 2, 162, 36, 0, 7);
      g.fill();
      g.strokeStyle = "#d3ab55";
      g.lineWidth = 4;
      g.stroke();
    }
    marble(g, rng, 0, 306, W, 94, "#4c6757", "rgba(210,225,205,0.4)", 26);
    g.fillStyle = "#c9a04c";
    for (const y of [22, 288, 300]) g.fillRect(0, y, W, 6);
  },
];

const F = 640;
const FLOORS: ((g: G, rng: Rng) => void)[] = [
  // Beaten earth.
  (g, rng) => {
    g.fillStyle = "#9a7f5c";
    g.fillRect(0, 0, F, F);
    age(g, rng, F, F, 900);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = "rgba(70,52,34,0.35)";
      g.fillRect(rng() * F, rng() * F, 1 + rng() * 4, 1 + rng() * 3);
    }
  },
  // Boards.
  (g, rng) => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const y = (i * F) / n;
      g.fillStyle = ["#9a6b42", "#8c5f39", "#a5764b"][Math.floor(rng() * 3)];
      g.fillRect(0, y, F, F / n);
      g.strokeStyle = "rgba(60,34,16,0.28)";
      g.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        const ly = y + rng() * (F / n);
        g.beginPath();
        g.moveTo(0, ly);
        g.bezierCurveTo(F / 3, ly + 4, (2 * F) / 3, ly - 4, F, ly);
        g.stroke();
      }
      g.fillStyle = "rgba(40,22,10,0.75)";
      g.fillRect(0, y, F, 2);
      g.fillRect(rng() * F, y, 2.5, F / n);
    }
  },
  // Black and white mosaic, round a star.
  (g) => {
    g.fillStyle = "#ece3d0";
    g.fillRect(0, 0, F, F);
    g.strokeStyle = "#2f2a27";
    g.lineWidth = 14;
    g.strokeRect(26, 26, F - 52, F - 52);
    g.lineWidth = 7;
    for (let i = 0; i < 17; i++) {
      const p = 54 + i * 32;
      for (const [x, y] of [
        [p, 50],
        [p, F - 68],
        [50, p],
        [F - 68, p],
      ])
        g.strokeRect(x, y, 18, 18);
    }
    g.lineWidth = 6;
    g.strokeRect(92, 92, F - 184, F - 184);
    const c = F / 2;
    for (let k = 0; k < 3; k++) {
      const r = 190 - k * 62;
      g.fillStyle = ["#2f2a27", "#ece3d0", "#9d3a28"][k];
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const d = i % 2 ? r * 0.62 : r;
        g.lineTo(c + Math.cos(a) * d, c + Math.sin(a) * d);
      }
      g.fill();
    }
    // The joints between the little stones.
    g.strokeStyle = "rgba(120,108,90,0.3)";
    g.lineWidth = 1;
    for (let i = 0; i < F; i += 6) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, F);
      g.moveTo(0, i);
      g.lineTo(F, i);
      g.stroke();
    }
  },
  // Squares and rounds of coloured marble, as in the Pantheon.
  (g, rng) => {
    marble(g, rng, 0, 0, F, F, "#ece6da", "rgba(120,110,120,0.4)", 30);
    const n = 4;
    const s = F / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const x = i * s + 12;
        const y = j * s + 12;
        const d = s - 24;
        if ((i + j) % 2) {
          marble(g, rng, x, y, d, d, "#d8b062", "rgba(130,70,30,0.4)", 6);
          g.fillStyle = "#6e2d2a";
          g.beginPath();
          g.arc(x + d / 2, y + d / 2, d * 0.38, 0, 7);
          g.fill();
        } else {
          marble(g, rng, x, y, d, d, "#58735f", "rgba(215,228,210,0.4)", 6);
          marble(
            g,
            rng,
            x + 26,
            y + 26,
            d - 52,
            d - 52,
            "#efe9dd",
            "rgba(120,110,120,0.4)",
            4,
          );
        }
      }
  },
];

export function wallPicture(level: number): CanvasTexture {
  return canvasTexture(W, H, (g) => WALLS[level](g, mulberry32(31 + level)));
}
export function floorPicture(level: number): CanvasTexture {
  return canvasTexture(F, F, (g) => FLOORS[level](g, mulberry32(71 + level)));
}
/** A woven rug: stripes, lozenges and a fringe. */
export function rugPicture(): CanvasTexture {
  return canvasTexture(512, 352, (g) => {
    g.fillStyle = "#8c2f2b";
    g.fillRect(0, 0, 512, 352);
    g.fillStyle = "#d9b266";
    for (const x of [26, 62, 440, 476]) g.fillRect(x, 0, 10, 352);
    g.fillStyle = "#2d4a5c";
    g.fillRect(40, 0, 18, 352);
    g.fillRect(454, 0, 18, 352);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = 122 + i * 90;
        const y = 44 + j * 88;
        g.fillStyle = (i + j) % 2 ? "#d9b266" : "#2d4a5c";
        g.beginPath();
        g.moveTo(x, y - 34);
        g.lineTo(x + 34, y);
        g.lineTo(x, y + 34);
        g.lineTo(x - 34, y);
        g.fill();
        g.fillStyle = "#f0e2c4";
        g.fillRect(x - 6, y - 6, 12, 12);
      }
    // The weave.
    g.fillStyle = "rgba(0,0,0,0.08)";
    for (let y = 0; y < 352; y += 4) g.fillRect(0, y, 512, 1.6);
  });
}
/** Dust, crumbs and straw, thinning out to nothing. */
export function dustPicture(): CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    const rng = mulberry32(5);
    for (let i = 0; i < 260; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() ** 0.8 * 92;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      const f = 1 - r / 118;
      g.fillStyle = `rgba(74,58,42,${0.22 * f})`;
      g.beginPath();
      g.ellipse(x, y, 6 + rng() * 20, 4 + rng() * 11, a, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 90; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * 96;
      g.save();
      g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      g.rotate(rng() * 6);
      g.fillStyle = ["#d9bd77", "#5a4632", "#8f7a55"][i % 3];
      g.fillRect(0, 0, 2 + rng() * 14, 1.6);
      g.restore();
    }
  });
}
