/**
 * The people who fill the stands: what they look like, how they sit and how
 * they cheer. Read by Stands.tsx, which draws the nearest with full bodies
 * and the rest as light figures carved from the same (walk/bystanders.ts).
 */
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";
import type { aim as Aim } from "../walk/aim";
import { aim } from "../walk/aim";
import { cloakJob, HAIR_COLORS, type Kit, type Look, part } from "../walk/body";
import {
  type Carved,
  carve,
  onHead,
  type Source,
  type Stage,
  type Take,
} from "../walk/bystanders";
import { FACES } from "../walk/faces";
import { HATS } from "../walk/hats";
import type { Sitter } from "./seating";

type Body = Parameters<typeof Aim>[0];

/* -------------------------------------------------------------- poses */

/** Hands in the lap, leaning in, talking to a neighbour, arms folded. */
export const SITS = 4;
/** Both arms up, a fist shaken, clapping. */
export const CHEERS = 3;

const SIDES = [
  ["l", 1],
  ["r", -1],
] as const;
const arm = (
  b: Body,
  s: "l" | "r",
  upper: readonly [number, number, number],
  lower: readonly [number, number, number],
  k: number,
) => {
  aim(b, `upperarm_${s}`, `lowerarm_${s}`, upper, k);
  aim(b, `lowerarm_${s}`, `hand_${s}`, lower, k);
};

/** Over the seated clip; `t` goes round once a cycle, `k` is how much. */
export function sitPose(b: Body, how: number, t: number, k = 1) {
  b.model.updateMatrixWorld(true);
  const sway = Math.sin(t * Math.PI * 2);
  if (how === 1) {
    // Forearms on the knees, not to miss a thing.
    aim(b, "spine_01", "spine_03", [0.02 * sway, 0.84, 0.54], k);
    aim(b, "neck_01", "Head", [0, 1, 0.12], k);
    for (const [s, x] of SIDES)
      arm(b, s, [x * 0.22, -0.72, 0.62], [x * -0.34, -0.3, 0.86], k);
    return;
  }
  aim(b, "spine_01", "spine_03", [0.03 * sway, 1, how === 3 ? -0.02 : 0.08], k);
  if (how === 2) {
    // A word to whoever sits beside them, one hand making the point.
    aim(b, "neck_01", "Head", [0.16, 1, 0.1], k);
    arm(b, "l", [0.4, -0.85, 0.3], [0.2, 0.25 + 0.3 * sway, 0.9], k);
    arm(b, "r", [-0.2, -0.95, 0.06], [0.24, -0.5, 0.83], k);
  } else if (how === 3) {
    arm(b, "l", [0.3, -0.9, 0.34], [-0.86, 0.12, 0.48], k);
    arm(b, "r", [-0.3, -0.9, 0.38], [0.84, 0.04, 0.56], k);
  } else
    for (const [s, x] of SIDES)
      arm(b, s, [x * 0.2, -0.95, 0.06], [x * -0.34, -0.5, 0.8], k);
}

/** Over standing still, on their feet. */
export function cheerPose(b: Body, how: number, t: number, k = 1) {
  b.model.updateMatrixWorld(true);
  const a = Math.sin(t * Math.PI * 2);
  aim(b, "spine_01", "spine_03", [0.05 * a, 1, 0.06], k);
  if (how === 0)
    for (const [s, x] of SIDES)
      arm(
        b,
        s,
        [x * (0.5 + 0.08 * a), 0.8, 0.25],
        [x * (0.12 - 0.2 * a), 1, 0.12],
        k,
      );
  else if (how === 1) {
    arm(b, "r", [-0.35, 0.55 + 0.3 * a, 0.45], [0.05, 1, 0.1 - 0.35 * a], k);
    arm(b, "l", [0.3, -0.9, 0.25], [-0.2, 0.2, 0.9], k);
  } else
    for (const [s, x] of SIDES)
      arm(
        b,
        s,
        [x * 0.42, -0.45, 0.72],
        [x * (-0.42 + 0.3 * (0.5 + 0.5 * a)), 0.62, 0.55],
        k,
      );
}

/** Moments kept of each. */
const [SAT, STOOD] = [2, 6];
const TAKES: Take[] = [
  ...Array.from({ length: SITS }, (_, how) => ({
    clip: "Sitting_Idle_Loop",
    frames: SAT,
    // The two ends of the sway.
    hold: (b: Body, share: number) => sitPose(b, how, 0.25 + share),
  })),
  ...Array.from({ length: CHEERS }, (_, how) => ({
    clip: "Idle_Loop",
    frames: STOOD,
    hold: (b: Body, share: number) => cheerPose(b, how, share),
  })),
];

/** The crowd by their luck, in so many parts, each up or down together. */
const PARTS = 32;
export const partOf = (luck: number) => Math.floor(luck * PARTS) % PARTS;
/** Those of little luck are up at the first noise, the last hardly ever; and
 * nobody stays half way, however long it is only fairly loud. */
export function rise(up: number[], roar: number, dt: number) {
  for (let k = 0; k < PARTS; k++) {
    const at = 0.12 + (k / PARTS) * 0.75;
    // Once up, they stay a little longer.
    const want = roar > (up[k] > 0.5 ? at - 0.06 : at) ? 1 : 0;
    const by = dt * (want ? 2.6 : 1.5);
    up[k] += Math.max(-by, Math.min(by, want - up[k]));
  }
}
export const eased = (t: number) => t * t * (3 - 2 * t);
/** Rounds of a cheer, or a sway, in a second. */
export const paceOf = (luck: number) => ({
  cheer: 0.9 + luck * 0.6,
  sit: 0.1 + luck * 0.08,
});

export const uniforms = () => ({
  uTime: { value: 0 },
  /** How far each part of the crowd is on their feet. */
  uUp: { value: new Array<number>(PARTS).fill(0) },
  /** Nobody is drawn close to the line between these two. */
  uFrom: { value: [0, 0, 0] as number[] },
  uTo: { value: [0, 0, 0] as number[] },
});

/**
 * The same in the shader. An instance's `iDo` is their luck, then how they
 * sit and, times SITS, how they cheer. Those nearer the camera's place at the
 * last choosing than `uReach` are left to the finer figures.
 */
export const inStands = (
  shared: ReturnType<typeof uniforms>,
  reach?: { value: number[] },
): Stage => ({
  key: `stands ${!!reach}`,
  uniforms: { ...shared, ...(reach && { uReach: reach }) },
  declare: `uniform float uTime;
uniform float uUp[${PARTS}];
uniform vec3 uFrom;
uniform vec3 uTo;
${reach ? "uniform vec4 uReach;" : ""}`,
  pose: `float luck = iDo.x;
int how = int(iDo.y + 0.5);
float up = smoothstep(0.0, 1.0, uUp[int(luck * ${PARTS}.0) % ${PARTS}]);
vec3 here = (modelMatrix * vec4(iAt.xyz, 1.0)).xyz + vec3(0.0, 0.8, 0.0);
vec3 line = uTo - uFrom;
float along = clamp(dot(here - uFrom, line) / max(dot(line, line), 0.01), 0.0, 1.0);
bool gone = distance(here, uFrom + line * along) < 1.3;
${reach ? "gone = gone || distance(here, uReach.xyz) < uReach.w;" : ""}
bAt = vec3(0.0);
bNormal = vec3(0.0, 1.0, 0.0);
if (!gone) {
  vec3 n = vec3(0.0);
  if (up < 1.0) {
    int row = (how % ${SITS}) * ${SAT};
    vec4 a = bRow(row);
    vec4 b = bRow(row + 1);
    float k = 0.5 + 0.5 * sin(6.2832 * (uTime * (0.1 + luck * 0.08) + luck * 9.0));
    bAt = mix(a.xyz, b.xyz, k) * (1.0 - up);
    n = mix(bTurned(a.w), bTurned(b.w), k) * (1.0 - up);
  }
  if (up > 0.0) {
    float t = fract(uTime * (0.9 + luck * 0.6) + luck * 9.0) * ${STOOD}.0;
    int row = ${SITS * SAT} + (how / ${SITS}) * ${STOOD};
    vec4 a = bRow(row + int(t) % ${STOOD});
    vec4 b = bRow(row + (int(t) + 1) % ${STOOD});
    bAt += mix(a.xyz, b.xyz, fract(t)) * up;
    n += mix(bTurned(a.w), bTurned(b.w), fract(t)) * up;
  }
  bNormal = normalize(n);
}`,
});

/* ------------------------------------------------------------ carving */

/** From near to far: how coarse, by the size of what is made one point. The
 * far ones start with few enough (mannequin), which are all kept. */
const GRAINS = { near: 0.8, middle: 2.3, far: 0.2 };
export type Tier = keyof typeof GRAINS;
export const TIERS = Object.keys(GRAINS) as Tier[];

/** Rings of points round a line of [bone it goes with, where, how wide, how
 * deep], closed at a point where there is no width. */
type Ring = readonly [bone: string, at: Vector3, wide: number, deep: number];
function limb(kit: Kit, sides: number, rings: Ring[]) {
  const [p, n, fit, bone, weight, ix]: number[][] = [[], [], [], [], [], []];
  const { base, height } = kit.measure;
  const line = rings[rings.length - 1][1].clone().sub(rings[0][1]).normalize();
  // Limbs held out to the sides are as deep as they are high.
  const side = new Vector3(Math.abs(line.x) > 0.7 ? 0 : 1, 0, 0);
  if (side.x === 0) side.set(0, 1, 0);
  const fore = new Vector3(0, 0, 1);
  const q = new Vector3();
  const o = new Vector3();
  rings.forEach(([name, at, wide, deep], k) => {
    for (let i = 0; i < sides; i++) {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      o.copy(side)
        .multiplyScalar(Math.sin(a) * wide)
        .addScaledVector(fore, Math.cos(a) * deep);
      q.copy(at).add(o);
      p.push(q.x, q.y, q.z);
      // A mark in the last, so that it is not taken for a hanging skirt.
      fit.push(q.x / height, (q.y - base) / height, q.z / height, 0.3);
      if (o.lengthSq() < 1e-6) o.copy(line);
      n.push(...o.normalize().toArray());
      bone.push(kit.bones.indexOf(name), 0, 0, 0);
      weight.push(1, 0, 0, 0);
      if (k === rings.length - 1) continue;
      const [c, d] = [k * sides + i, k * sides + ((i + 1) % sides)];
      ix.push(c, d, c + sides, d, d + sides, c + sides);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new Float32BufferAttribute(n, 3));
  g.setAttribute("aFit", new Float32BufferAttribute(fit, 4));
  g.setAttribute("skinIndex", new Float32BufferAttribute(bone, 4));
  g.setAttribute("skinWeight", new Float32BufferAttribute(weight, 4));
  g.setIndex(ix);
  return g;
}

/**
 * For the far side: the fewest shapes that still sit, stand and wave as the
 * others do, on the same bones.
 */
function mannequin(kit: Kit): Source[] {
  const at = (name: string, x = 0, y = 0, z = 0) =>
    (
      kit.scene.getObjectByName(name)?.getWorldPosition(new Vector3()) ??
      new Vector3()
    ).add(new Vector3(x, y, z));
  kit.scene.updateMatrixWorld(true);
  const woman = kit.sex === "female";
  const head = kit.head.at.clone().add(new Vector3(0, 0.1, 0.02));
  const up = (y: number, z = 0) => head.clone().add(new Vector3(0, y, z));
  const cloth = [
    limb(kit, 5, [
      ["pelvis", at("pelvis", 0, -0.08), 0.19, 0.15],
      ["spine_02", at("spine_02"), 0.155, 0.12],
      ["spine_03", at("upperarm_l").setX(0).setZ(0), 0.2, 0.1],
      ["neck_01", at("neck_01", 0, 0.03), 0.055, 0.05],
    ]),
  ];
  const skin = [
    limb(kit, 5, [
      ["Head", up(-0.13), 0.05, 0.05],
      ["Head", up(-0.03, 0.015), 0.08, 0.1],
      ["Head", up(0.07), 0.07, 0.08],
    ]),
  ];
  const hair = [
    limb(kit, 5, [
      ["Head", up(-0.03, -0.045), 0.088, 0.075],
      ["Head", up(0.075, -0.012), 0.088, 0.105],
      ["Head", up(woman ? 0.16 : 0.145, -0.02), 0.02, 0.02],
    ]),
  ];
  for (const s of ["l", "r"]) {
    cloth.push(
      limb(kit, 4, [
        [`thigh_${s}`, at(`thigh_${s}`), 0.11, 0.12],
        [`thigh_${s}`, at(`calf_${s}`), 0.09, 0.09],
        // A long skirt goes on to the ankles.
        ...(woman ? [[`calf_${s}`, at(`foot_${s}`), 0.11, 0.1] as const] : []),
      ]),
      limb(kit, 3, [
        [`upperarm_${s}`, at(`upperarm_${s}`), 0.075, 0.075],
        [`upperarm_${s}`, at(`lowerarm_${s}`), 0.062, 0.062],
      ]),
    );
    skin.push(
      limb(kit, 3, [
        [`lowerarm_${s}`, at(`lowerarm_${s}`), 0.045, 0.045],
        [`hand_${s}`, at(`hand_${s}`, s === "l" ? 0.13 : -0.13), 0.034, 0.034],
      ]),
    );
    if (!woman)
      skin.push(
        limb(kit, 3, [
          [`calf_${s}`, at(`calf_${s}`), 0.06, 0.06],
          [`foot_${s}`, at(`foot_${s}`, 0, -0.08, 0.02), 0.045, 0.06],
        ]),
      );
  }
  return [
    ...cloth.map((g) => ({ part: "cloth" as const, g })),
    ...skin.map((g) => ({ part: "skin" as const, g })),
    ...hair.map((g) => ({ part: "hair" as const, g })),
  ];
}

type Cast = Record<Tier, Carved>;
const casts = new WeakMap<Kit, Cast>();
/** The figures of a kit, once they are ready. */
export const castOf = (kit: Kit) => casts.get(kit);

/** The jobs of making them, a little at a time (body.ts prepare). */
export function castJobs(kit: Kit): (() => unknown)[] {
  if (casts.has(kit)) return [];
  const male = kit.sex === "male";
  const made = {} as Cast;
  return [
    cloakJob(kit),
    ...TIERS.map((tier) => () => {
      const c = carve(
        kit,
        tier === "far"
          ? mannequin(kit)
          : [
              { part: "skin", g: part(kit, "limbs") },
              { part: "cloth", g: kit.tunic },
              { part: "hair", g: part(kit, HAIR[kit.sex]) },
              { part: "cloak", g: part(kit, "cloak") },
              male
                ? {
                    part: "straw",
                    g: onHead(HATS[1].geometry, kit, HATS[1].up),
                  }
                : { part: "veil", g: part(kit, "veil") },
            ],
        TAKES,
        GRAINS[tier],
      );
      made[tier] = c;
      return c.steps;
    }),
    () => {
      casts.set(kit, made);
    },
  ];
}
/** The one cut of hair all the light figures have. */
const HAIR = { male: "Hair_Forward", female: "Hair_Knot" };

/* -------------------------------------------------------------- looks */

const colours = (...all: string[]) => all.map((c) => new Color(c));
const DYES = colours("#7a2f24", "#7a2f24", "#4a2f52", "#2f4a63", "#3d5238");
const CLOAKS = colours("#8a7a5e", "#6d4a35", "#5c6a5a", "#7b3a2c", "#a08c68");
const VEILS = colours("#d8cbb4", "#a8715c", "#6f8391", "#b99a5c", "#8a9a78");
const CUTS = {
  male: [
    "Hair_Forward",
    "Hair_Buzzed",
    "Hair_Forward",
    "Hair_SimpleParted",
    "Hair_Curls",
    "Hair_Receding",
  ],
  female: ["Hair_Knot", "Hair_Knot", "Hair_Buns", "Hair_Plait", "Hair_Waves"],
};
/** Light to dark, how many are of each skin tone, out of twenty. */
const SKINS = [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 5];

/** One of the many dice of the same person, 0..1. */
const pick = (seed: number, k: number) => {
  const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const among = <T>(list: readonly T[], at: number) =>
  list[Math.floor(at * list.length)];

/** Which hat they wear, or -1: straw, against the sun. */
export const hatOn = (s: Sitter) =>
  !s.female && pick(s.seed, 9) < 0.09 ? 1 : -1;
export const luckOf = (s: Sitter) => pick(s.seed, 10);
export const waysOf = (s: Sitter) => ({
  sit: Math.floor(pick(s.seed, 11) * SITS),
  cheer: Math.floor(pick(s.seed, 12) * CHEERS),
});

export function lookOf(s: Sitter): Look {
  const roll = (k: number) => pick(s.seed, k);
  const sex = s.female ? "female" : "male";
  const grey = roll(1) < 0.16;
  const wrapped = roll(2) < (s.female ? 0.34 : 0.12);
  const hat = hatOn(s) >= 0;
  const trim = roll(3);
  return {
    cloth: s.c,
    skin: among(SKINS, roll(4)),
    face: Math.floor(roll(5) * FACES[sex].length),
    hair: hat ? "Hair_Buzzed" : among(CUTS[sex], roll(6)),
    hairColor: grey
      ? HAIR_COLORS[HAIR_COLORS.length - 1]
      : HAIR_COLORS[Math.floor(roll(7) * (HAIR_COLORS.length - 1))],
    beard: !s.female && roll(8) < (grey ? 0.5 : 0.22),
    stubble: s.female || roll(13) < 0.5 ? 0 : 0.4,
    age: grey ? 1 : 0,
    trim: s.female
      ? trim < 0.3
        ? "bands"
        : "plain"
      : trim < 0.42
        ? "stripes"
        : trim < 0.54
          ? "roundels"
          : "plain",
    dye: among(DYES, roll(14)),
    cloak: wrapped ? among(s.female ? VEILS : CLOAKS, roll(15)) : undefined,
    veil: s.female && wrapped && roll(16) < 0.6,
  };
}
