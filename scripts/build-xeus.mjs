/**
 * Turns the art of Xeus (scripts/art/xeus.png, 400 x 400) into the two small
 * pictures the game loads:
 *
 *  - xeus/face.webp: his face, redrawn large in flat colours with clean
 *    edges, to be laid over the sculpted head (xeus/head.ts) from the very
 *    angle he was painted at;
 *  - xeus/portrait.webp: the art itself, cut to a square, for the guide.
 *
 * Run: node scripts/build-xeus.mjs
 */
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ART = fileURLToPath(new URL("./art/xeus.png", import.meta.url));
const OUT = fileURLToPath(new URL("../src/city/xeus/", import.meta.url));

/** The part of the art that is his face (the same numbers are in head.ts). */
const FACE = { left: 150, top: 95, width: 150, height: 170 };
const SCALE = 5;

/** The flat colours he is painted in. */
const PALETTE = [
  "#000000",
  "#171717",
  "#1f2726",
  "#00262d",
  "#003540",
  "#00454f",
  "#00514d",
  "#006060",
  "#00776e",
  "#0a9384",
  "#12b09b",
  "#0ec4ac",
  "#3f7a75",
  "#56f0da",
  "#7fb6cc",
  "#5e93b4",
  "#ffa684",
  "#123c36",
].map((h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)));

// What is not his face is painted out: the hat, the background, the collar,
// and the cigar, which are all solid things of their own on the model.
const at = (points) =>
  points
    .map(([x, y]) => `${(x - FACE.left) * SCALE},${(y - FACE.top) * SCALE}`)
    .join(" ");
const over = `<svg xmlns="http://www.w3.org/2000/svg" width="${FACE.width * SCALE}" height="${FACE.height * SCALE}">
  <polygon fill="#0b0f0f" points="${at([
    [150, 95],
    [300, 95],
    [300, 108],
    [262, 104.5],
    [200, 105.5],
    [193, 107],
    [150, 158],
  ])}"/>
  <polygon fill="#0b0f0f" points="${at([
    [150, 186],
    [166, 194],
    [166, 236],
    [200, 262],
    [235, 258],
    [268, 255],
    [300, 240],
    [300, 265],
    [150, 265],
  ])}"/>
  <polygon fill="#000000" points="${at([
    [262, 227],
    [276, 217.5],
    [290, 214.5],
    [300, 212],
    [300, 233],
    [283, 233],
    [268, 230.5],
  ])}"/>
  <polygon fill="#0b0f0f" points="${at([
    [273, 95],
    [300, 95],
    [300, 214],
    [289, 213],
    [279, 199],
    [275, 184],
    [278, 170],
    [272, 152],
    [276, 135],
    [273, 120],
  ])}"/>
</svg>`;

const { data, info } = await sharp(ART)
  .extract(FACE)
  .resize(FACE.width * SCALE, FACE.height * SCALE, { kernel: "cubic" })
  .median(9)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 3) {
  // The pale yellow behind him, and its blurred edge.
  if (
    data[i] > 90 &&
    data[i + 1] > data[i] * 0.82 &&
    data[i + 2] < data[i] * 0.9 &&
    data[i + 1] < data[i] * 1.12
  ) {
    data.set([11, 15, 15], i);
    continue;
  }
  let best = PALETTE[0];
  let near = Number.POSITIVE_INFINITY;
  for (const c of PALETTE) {
    const d =
      (data[i] - c[0]) ** 2 +
      (data[i + 1] - c[1]) ** 2 +
      (data[i + 2] - c[2]) ** 2;
    if (d < near) {
      near = d;
      best = c;
    }
  }
  data.set(best, i);
}
const flat = await sharp(data, { raw: { ...info, channels: 3 } })
  // Takes out the thin false lines where two colours were mixed.
  .median(9)
  .composite([{ input: Buffer.from(over) }])
  .png()
  .toBuffer();
const face = await sharp(flat)
  .resize(512, 512, { fit: "fill", kernel: "lanczos3" })
  .webp({ quality: 84 })
  .toFile(`${OUT}face.webp`);
const portrait = await sharp(ART)
  .extract({ left: 88, top: 6, width: 258, height: 258 })
  .resize(256, 256)
  .webp({ quality: 82 })
  .toFile(`${OUT}portrait.webp`);
console.log(`face ${face.size} bytes, portrait ${portrait.size} bytes`);
