/**
 * What things are made of. Every wall, roof, road and hillside gets the grain
 * of its material: courses of brick, joints between blocks, rows of tiles,
 * trodden earth. Nothing is downloaded: each pattern is a small repeating
 * picture worked out once in the browser, holding the surface's slopes (for
 * the light to catch) and how light or dark it is. Seen from afar the
 * pictures average themselves out, so nothing shimmers, and a surface costs
 * two or three texture reads.
 */
import {
  type DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  DataTexture as Texture,
} from "three";
import { mulberry32 } from "../lib/geo";
import { CONTACT, CONTACT_HALF } from "./contact";

/* ------------------------------------------------------------- patterns */

/**
 * Height in metres and tone (1 = as painted) at a point of the picture, whose
 * pixel is `k`. Made for a size in pixels, so that its noise can be worked out
 * beforehand, a row at a time.
 */
type Field = (u: number, v: number, k: number) => readonly [number, number];
type Maker = (px: number) => Field;

const fade = (t: number) => t * t * (3 - 2 * t);
const step = (a: number, b: number, x: number) =>
  fade(Math.min(1, Math.max(0, (x - a) / (b - a))));
const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * A cloudy picture, about -1..1, repeating at its edges: smooth noise in ever
 * finer layers, the first `first` cells across.
 */
function cloud(seed: number, first: number, octaves: number, px: number) {
  const sum = new Float32Array(px * px);
  const cell = new Uint16Array(px);
  const part = new Float32Array(px);
  const row = [new Float32Array(px), new Float32Array(px)];
  let strength = 0.5;
  for (let o = 0; o < octaves; o++) {
    const n = first * 2 ** o;
    const rng = mulberry32(seed + o);
    const grid = Float32Array.from({ length: n * n }, () => rng() * 2 - 1);
    for (let i = 0; i < px; i++) {
      const x = ((i + 0.5) / px) * n;
      cell[i] = x;
      part[i] = fade(x - cell[i]);
    }
    const stretch = (line: number, out: Float32Array) => {
      const g = (line % n) * n;
      for (let i = 0; i < px; i++) {
        const a = grid[g + cell[i]];
        out[i] = a + (grid[g + ((cell[i] + 1) % n)] - a) * part[i];
      }
    };
    let at = -1;
    for (let j = 0; j < px; j++) {
      if (cell[j] !== at) {
        at = cell[j];
        stretch(at, row[0]);
        stretch(at + 1, row[1]);
      }
      const f = part[j];
      const [top, low] = row;
      for (let i = 0, k = j * px; i < px; i++, k++)
        sum[k] += (top[i] + (low[i] - top[i]) * f) * strength;
    }
    strength *= 0.55;
  }
  return sum;
}

/** Blocks or bricks in staggered courses, each its own shade. */
function courses(o: {
  size: number;
  rows: number;
  across: number;
  joint: number;
  depth: number;
  vary: number;
  rough: number;
  mortar: number;
}): Maker {
  const rng = mulberry32(o.rows * 31 + o.across);
  const shade = Array.from({ length: o.rows * o.across }, () => rng());
  const slide = Array.from(
    { length: o.rows },
    (_, r) => (r % 2) * 0.5 + rng() * 0.24,
  );
  return (px) => {
    const grain = cloud(o.rows, 12, 4, px);
    return (u, v, k) => {
      const y = v * o.rows;
      const r = Math.floor(y) % o.rows;
      const x = mod(u * o.across + slide[r], o.across);
      const c = Math.floor(x);
      const fx = x - c;
      const fy = y - Math.floor(y);
      // Distance to the nearest joint, in metres.
      const edge = Math.min(
        (Math.min(fx, 1 - fx) * o.size) / o.across,
        (Math.min(fy, 1 - fy) * o.size) / o.rows,
      );
      const n = grain[k];
      const face = step(o.joint * 0.3, o.joint, edge + n * o.joint * 0.4);
      const tone = 1 + (shade[r * o.across + c] - 0.5) * o.vary + n * 0.14;
      return [
        face * o.depth + n * o.rough,
        tone * (o.mortar + (1 - o.mortar) * face),
      ];
    };
  };
}

/** Flat pans with a round cover tile over each seam, lapped row on row. */
const tegulae: Maker = (px) => {
  const rng = mulberry32(77);
  const N = 8;
  const shade = Array.from({ length: N * N }, () => rng());
  const grain = cloud(5, 8, 4, px);
  return (u, v, k) => {
    const x = u * N;
    const y = v * N;
    const c = Math.floor(x) % N;
    const r = Math.floor(y) % N;
    const fx = Math.abs(x - Math.floor(x) - 0.5) * 2;
    const fy = y - Math.floor(y);
    const cover = Math.sqrt(Math.max(0, 1 - (fx / 0.42) ** 2));
    const lap = step(0, 0.09, fy) * (1 - fy * 0.5);
    const n = grain[k];
    const tone =
      0.9 + (shade[r * N + c] - 0.5) * 0.34 + cover * 0.16 + n * 0.22;
    return [
      cover * 0.05 + lap * 0.025 + n * 0.006,
      tone *
        (0.62 + 0.38 * step(0, 0.12, fy)) *
        (fx > 0.42 && fx < 0.56 ? 0.72 : 1),
    ];
  };
};

/** Big worn stones of all shapes, close fitted, as on the consular roads. */
const basalt: Maker = (px) => {
  const rng = mulberry32(12);
  const N = 13;
  const cx = Array.from({ length: N * N }, () => 0.5 + (rng() - 0.5) * 0.75);
  const cy = Array.from({ length: N * N }, () => 0.5 + (rng() - 0.5) * 0.75);
  const shade = Array.from({ length: N * N }, () => rng());
  const grain = cloud(9, 10, 4, px);
  return (u, v, k) => {
    const x = u * N;
    const y = v * N;
    const ci = Math.floor(x);
    const cj = Math.floor(y);
    let a = 9;
    let b = 9;
    let id = 0;
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (let i = ci - 1; i <= ci + 1; i++) {
        const c = ((j + N) % N) * N + ((i + N) % N);
        const dx = i + cx[c] - x;
        const dy = j + cy[c] - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < a) {
          b = a;
          a = d;
          id = c;
        } else if (d < b) b = d;
      }
    }
    const n = grain[k];
    const face = step(0.0, 0.16, b - a + n * 0.06);
    return [
      face * 0.016 + n * 0.007,
      (0.66 + 0.34 * face) * (0.98 + (shade[id] - 0.5) * 0.3 + n * 0.26),
    ];
  };
};

const cloudy =
  (seed: number, first: number, high: number, tone: number): Maker =>
  (px) => {
    const n = cloud(seed, first, 5, px);
    return (_u, _v, k) => [n[k] * high, 1 + n[k] * tone];
  };

/** Trodden earth, with grit and small stones in it. */
const earth: Maker = (px) => {
  const soft = cloud(21, 5, 5, px);
  const grit = cloud(33, 40, 2, px);
  return (_u, _v, k) => {
    const s = soft[k];
    const stone = step(0.4, 0.66, grit[k] + s * 0.12);
    return [s * 0.035 + stone * 0.009, 1 + s * 0.34 + stone * 0.12];
  };
};

/** Leaves in clumps, dark between them. */
const leaves: Maker = (px) => {
  const big = cloud(41, 7, 3, px);
  const small = cloud(43, 26, 2, px);
  return (_u, _v, k) => {
    const n = big[k] * 0.6 + small[k] * 0.8;
    return [n * 0.22, 0.95 + n * 0.9];
  };
};

/** Woven wool, a thread to every eight millimetres, a little creased. */
const wool: Maker = (px) => {
  const crease = cloud(81, 4, 3, px);
  return (u, v, k) => {
    const thread =
      Math.sin(u * Math.PI * 128) * Math.sin((v + u * 0.5) * Math.PI * 128);
    return [
      crease[k] * 0.007 + thread * 0.0002,
      1 + crease[k] * 0.09 + thread * 0.03,
    ];
  };
};

const PATTERNS = {
  plaster: { size: 5, px: 256, make: cloudy(3, 5, 0.012, 0.16) },
  marble: { size: 7, px: 256, make: cloudy(61, 3, 0.004, 0.16) },
  ashlar: {
    size: 4.8,
    px: 512,
    make: courses({
      size: 4.8,
      rows: 8,
      across: 4,
      joint: 0.022,
      depth: 0.014,
      vary: 0.16,
      rough: 0.01,
      mortar: 0.62,
    }),
  },
  brick: {
    size: 2.4,
    px: 512,
    make: courses({
      size: 2.4,
      rows: 24,
      across: 8,
      joint: 0.013,
      depth: 0.008,
      vary: 0.42,
      rough: 0.006,
      mortar: 0.8,
    }),
  },
  slabs: {
    size: 6,
    px: 256,
    make: courses({
      size: 6,
      rows: 5,
      across: 4,
      joint: 0.035,
      depth: 0.012,
      vary: 0.2,
      rough: 0.008,
      mortar: 0.66,
    }),
  },
  tegulae: { size: 4, px: 256, make: tegulae },
  basalt: { size: 6.5, px: 512, make: basalt },
  earth: { size: 7, px: 512, make: earth },
  wool: { size: 0.5, px: 256, make: wool },
  leaves: { size: 3.4, px: 256, make: leaves },
} satisfies Record<string, { size: number; px: number; make: Maker }>;
export type Pattern = keyof typeof PATTERNS;

const made = new Map<Pattern, DataTexture>();

/** Red and green: the slope each way. Blue: the tone, halved. */
export function patternTexture(id: Pattern) {
  const had = made.get(id);
  if (had) return had;
  const { size, px, make } = PATTERNS[id];
  const field = make(px);
  const high = new Float32Array(px * px);
  const data = new Uint8Array(px * px * 4);
  for (let j = 0; j < px; j++) {
    for (let i = 0; i < px; i++) {
      const k = j * px + i;
      const [h, tone] = field((i + 0.5) / px, (j + 0.5) / px, k);
      high[k] = h;
      data[k * 4 + 2] = Math.min(255, Math.max(0, tone * 127.5));
      data[k * 4 + 3] = 255;
    }
  }
  const run = (2 * size) / px;
  const slope = (d: number) =>
    128 + Math.round(Math.min(1, Math.max(-1, d / run)) * 127);
  for (let j = 0; j < px; j++) {
    const up = ((j + 1) % px) * px;
    const down = ((j + px - 1) % px) * px;
    for (let i = 0; i < px; i++) {
      const k = (j * px + i) * 4;
      const row = j * px;
      data[k] = slope(
        high[row + ((i + 1) % px)] - high[row + ((i + px - 1) % px)],
      );
      data[k + 1] = slope(high[up + i] - high[down + i]);
    }
  }
  const t = new Texture(data, px, px, RGBAFormat);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  made.set(id, t);
  return t;
}

/* ------------------------------------------------------------ materials */

type Options = {
  pattern: Pattern;
  /** How the picture lies: up the walls, down a roof's slope, or flat. */
  lie?: "wall" | "roof" | "flat";
  /** How deep the relief is, 1 as made. */
  relief?: number;
  /** How strong its lights and darks are. */
  tone?: number;
  /** Broad stains and fading over many metres. */
  weather?: number;
  /** Darkened, and paved, where houses stand close (see contact.ts). */
  ground?: boolean;
  /** GLSL run after the colour is known; may use every `s…` name below. */
  extra?: {
    key: string;
    head?: string;
    colour: string;
    glow?: string;
    uniforms?: Record<string, { value: unknown }>;
  };
};

const VERTEX_HEAD = `#include <common>
varying vec3 sPos;
varying vec3 sNor;
varying vec3 sDims;
varying vec3 sEye;
varying vec2 sPlace;`;

/**
 * Positions in metres in the thing's own frame, so that joints and courses
 * run true along its walls whichever way it is turned.
 */
const VERTEX = `#include <begin_vertex>
sPos = transformed;
sNor = objectNormal;
sDims = vec3(1.0);
{
  mat4 sFrame = modelMatrix;
  #ifdef USE_INSTANCING
    sFrame = modelMatrix * instanceMatrix;
  #endif
  sDims = vec3(length(sFrame[0].xyz), length(sFrame[1].xyz), length(sFrame[2].xyz));
  vec4 sWorld = sFrame * vec4(transformed, 1.0);
  sPlace = sWorld.xz;
  sEye = (cameraPosition - sWorld.xyz) * mat3(sFrame[0].xyz / sDims.x, sFrame[1].xyz / sDims.y, sFrame[2].xyz / sDims.z);
  sPos *= sDims;
  sNor = normalize(sNor / sDims);
}`;

/** GLSL shared with the cloth (walk/cloth.ts). */
export const TILT = `/** Tilt a normal by a height's change across the screen, in metres. */
vec3 sTilt(vec3 at, vec3 n, vec2 dh, float face) {
  vec3 sx = dFdx(at);
  vec3 sy = dFdy(at);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}`;

const FRAGMENT_HEAD = `#include <common>
varying vec3 sPos;
varying vec3 sNor;
varying vec3 sDims;
varying vec3 sEye;
varying vec2 sPlace;
uniform sampler2D sMap;
uniform sampler2D sStain;
uniform vec4 sLook; // tiles a metre, relief, tone, weather
vec2 sSlope(vec3 t) { return (t.rg * 255.0 - 128.0) / 127.0; }
${TILT}`;

const PROJECT = {
  wall: `vec2 sUv = abs(sNor.y) > 0.7 ? sPos.xz : (sSide ? sPos.zy : sPos.xy);
vec2 sDx = abs(sNor.y) > 0.7 ? sPx.xz : (sSide ? sPx.zy : sPx.xy);
vec2 sDy = abs(sNor.y) > 0.7 ? sPy.xz : (sSide ? sPy.zy : sPy.xy);`,
  // Down the slope, so that each row laps over the one below it.
  roof: `float sFall = (sSide ? sNor.x : sNor.z) < 0.0 ? 1.0 : -1.0;
vec2 sTurn = vec2(1.0, sFall);
vec2 sUv = (sSide ? sPos.zx : sPos.xz) * sTurn;
vec2 sDx = (sSide ? sPx.zx : sPx.xz) * sTurn;
vec2 sDy = (sSide ? sPy.zx : sPy.xz) * sTurn;`,
  // On steep hillsides from the side, or it would be drawn out in streaks.
  flat: `bool sSteep = abs(sNor.y) < 0.78;
vec2 sUv = sSteep ? (sSide ? sPos.zy : sPos.xy) : sPos.xz;
vec2 sDx = sSteep ? (sSide ? sPx.zy : sPx.xy) : sPx.xz;
vec2 sDy = sSteep ? (sSide ? sPy.zy : sPy.xy) : sPy.xz;`,
};

const GROUND = `
float sNear = texture2D(sContact, sPlace / ${(CONTACT_HALF * 2).toFixed(1)} + 0.5).r;
#ifdef S_PAVED
  // The streets between houses are paved; open ground and hills are not.
  float sGreen = smoothstep(0.0, 0.06, vColor.g * 1.08 - vColor.r);
  float sPaved = smoothstep(0.1, 0.3, sNear + (sBroad.b - 0.5) * 0.9) * (1.0 - sGreen);
  if (sPaved > 0.003) {
    vec3 sStone = textureGrad(sPave, sUv / 6.5, sDx / 6.5, sDy / 6.5).rgb;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.245, 0.215) * sStone.b * 2.0, sPaved * 0.85);
    sGrad = mix(sGrad, sSlope(sStone), sPaved);
  }
#endif
diffuseColor.rgb *= 1.0 - 0.5 * sNear * sNear;`;

/** Give a material the grain of what it is made of. */
export function surfaced<M extends MeshStandardMaterial>(
  material: M,
  options: Options,
): M {
  const {
    pattern,
    lie = "wall",
    relief = 1,
    tone = 1,
    weather = 0.25,
    ground = false,
    extra,
  } = options;
  const uniforms = {
    sMap: { value: patternTexture(pattern) },
    sStain: { value: patternTexture("plaster") },
    sLook: { value: [1 / PATTERNS[pattern].size, relief, tone, weather] },
    ...(ground
      ? { sContact: CONTACT, sPave: { value: patternTexture("basalt") } }
      : null),
    ...extra?.uniforms,
  };
  // Only the open ground turns to paving; a road is paved already.
  const paved = ground && pattern === "earth";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", VERTEX_HEAD)
      .replace("#include <begin_vertex>", VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `${paved ? "#define S_PAVED\n" : ""}${FRAGMENT_HEAD}
${ground ? "uniform sampler2D sContact;\nuniform sampler2D sPave;" : ""}
${extra?.head ?? ""}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec3 sPx = dFdx(sPos);
vec3 sPy = dFdy(sPos);
bool sSide = abs(sNor.x) > abs(sNor.z);
${PROJECT[lie]}
vec3 sTex = textureGrad(sMap, sUv * sLook.x, sDx * sLook.x, sDy * sLook.x).rgb;
vec2 sGrad = sSlope(sTex) * sLook.y;
vec3 sBroad = textureGrad(sStain, sUv / 43.0, sDx / 43.0, sDy / 43.0).rgb;
${lie === "roof" ? "// Tiles lie on slopes, not on the upright ends of a vault.\nfloat sLaid = smoothstep(0.2, 0.45, abs(sNor.y));\nsTex.b = mix(0.5, sTex.b, sLaid);\nsGrad *= sLaid;" : ""}
${ground ? "// Grit underfoot, too fine to be seen from any distance.\nvec3 sGrit = textureGrad(sMap, sUv.yx * sLook.x * 5.3, sDx.yx * sLook.x * 5.3, sDy.yx * sLook.x * 5.3).rgb;\nsTex.b += (sGrit.b - 0.5) * 1.3;\nsGrad += sSlope(sGrit).yx * 0.7;" : ""}
float sTone = 1.0 + (sTex.b * 2.0 - 1.0) * sLook.z;
diffuseColor.rgb *= sTone * (1.0 + (sBroad.b * 2.0 - 1.0) * sLook.w * 4.0);
${ground ? GROUND : ""}
${extra?.colour ?? ""}`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
normal = sTilt(-vViewPosition, normal, vec2(dot(sGrad, sDx), dot(sGrad, sDy)), faceDirection);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\n${extra?.glow ?? ""}`,
      );
  };
  const key = `surface:${lie}:${ground}:${paved}:${extra?.key ?? ""}`;
  material.customProgramCacheKey = () => key;
  return material;
}
