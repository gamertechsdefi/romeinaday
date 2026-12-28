/**
 * The crowd a little way off. There are only so many full bodies
 * (Townspeople.tsx); beyond them, and before the plain figures of the city's
 * crowd (people/People.tsx), people are drawn as light figures carved from
 * the same dressed bodies: some hundreds of points each, a pose of the walk
 * and of standing baked for every one of them into a texture, and all of a
 * kind drawn at once. Each wears what their full body would (their skin,
 * hair, clothes, cloak, veil or hat), so no one changes as they come near.
 */
import {
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type InterleavedBufferAttribute,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  type Object3D,
  RGBAFormat,
  Vector3,
} from "three";
import { SKIN_TONES } from "../people/agents";
import { bear, recline } from "./bear";
import { type Kit, type Look, lying } from "./body";
import { posedBones } from "./cloak";
import { ride, skinned, smooth } from "./shape";

/** What a point belongs to, by how the shader colours it. */
const PART = {
  skin: 0,
  cloth: 1,
  hair: 2,
  cloak: 3,
  veil: 4,
  cap: 5,
  straw: 6,
};
type Part = keyof typeof PART;

/** The poses kept of each clip. */
const POSES = [
  ["Walk_Loop", 16],
  ["Idle_Loop", 6],
  ["Idle_Talking_Loop", 8],
  // Walking with something on one shoulder: only men are given these.
  ["Walk_Loop", 8, "l"],
  ["Walk_Loop", 8, "r"],
  // Lying back in a litter: only the grown.
  ["Idle_Loop", 4, "back"],
] as const;
/** Which of the poses a body is given. */
const posesOf = (kit: Kit) =>
  POSES.map(([, , held]) =>
    !held ? true : !kit.child && (held === "back" || kit.sex === "male"),
  );

/** So many moments of a clip, held as `hold` has it once the clip is played. */
export type Take = {
  clip: string;
  frames: number;
  hold?: (b: Parameters<typeof bear>[0], share: number) => void;
  /** Lying back: the skirts go with the legs. */
  laid?: boolean;
};
const streetTakes = (kit: Kit): Take[] =>
  POSES.filter((_, i) => posesOf(kit)[i]).map(([clip, frames, held]) => ({
    clip,
    frames,
    laid: held === "back",
    hold: held === "back" ? recline : held ? (b) => bear(b, held) : undefined,
  }));

export type Source = { part: Part; g: BufferGeometry | null };

/** Walking, standing, talking; bearing on the left shoulder or the right;
 * and lying back. */
export type Doing = 0 | 1 | 2 | 3 | 4 | 5;
/** Marks for `wears`. */
export const WEARS = {
  cloak: 1,
  veil: 2,
  beard: 4,
  cap: 8,
  straw: 16,
  boots: 32,
} as const;

/** Numbers kept for each person: where they are, and then how they look. */
const LOOKS = 20;
const INSTANCED = [
  ["iAt", 4],
  ["iDo", 4],
  ["iCloth", 4],
  ["iCloak", 4],
  ["iSkin", 4],
  ["iHair", 4],
  ["iDye", 4],
] as const;

type Any = BufferAttribute | InterleavedBufferAttribute;

/**
 * One kind of body, made light: the coarser its `grain`, the fewer points.
 * `steps` are still to be run, in order, before it can be shown.
 */
export function carve(
  kit: Kit,
  parts: Source[],
  takes: Take[] = streetTakes(kit),
  grain = 1,
) {
  const sources = parts.flatMap(({ part, g }) => (g ? [{ part, g }] : []));
  const body = skinned(kit.scene)[0];
  const { base, height: H } = kit.measure;
  const { at: headAt, scale } = kit.head;

  // Points are gathered by the little box they fall in, and stand as one.
  const members: { source: number; of: number[] }[] = [];
  const what: number[] = [];
  const fit: number[] = [];
  const face: number[] = [];
  const index: number[] = [];
  const p = new Vector3();
  sources.forEach(({ part, g }, source) => {
    const { position, aFit, color } = g.attributes as Record<string, Any>;
    const boxes = new Map<number, number>();
    const into: number[] = [];
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const head = p.y > headAt.y - 0.03 * scale && part !== "cloak";
      const size =
        grain *
        (part === "cloth"
          ? 0.095
          : part === "cloak"
            ? 0.115
            : head
              ? 0.041 * scale
              : 0.066);
      // The top of a sleeve is one with the shoulder it is sewn to.
      const w = part === "cloth" && aFit ? aFit.getW(i) : 0;
      const piece = w < 1.35 ? 0 : Math.floor(w);
      const cell = (v: number) => Math.round(v / size) + 512;
      const key =
        (((piece * 2 + (head ? 1 : 0)) * 1024 + cell(p.x)) * 1024 + cell(p.y)) *
          1024 +
        cell(p.z);
      let k = boxes.get(key);
      if (k === undefined) {
        k = members.length;
        boxes.set(key, k);
        members.push({ source, of: [] });
        what.push(PART[part], 1);
        if (aFit)
          fit.push(aFit.getX(i), aFit.getY(i), aFit.getZ(i), aFit.getW(i));
        else fit.push(p.x / H, (p.y - base) / H, p.z / H, 0);
        face.push(
          (p.x - headAt.x) / scale,
          (p.y - headAt.y) / scale,
          (p.z - headAt.z) / scale,
        );
        if (color) what[what.length - 1] = color.getX(i);
      }
      members[k].of.push(i);
      into.push(k);
    }
    const seen = new Set<number>();
    const ix = g.index;
    for (let i = 0; i < (ix?.count ?? position.count); i += 3) {
      const a = into[ix ? ix.getX(i) : i];
      const b = into[ix ? ix.getX(i + 1) : i + 1];
      const c = into[ix ? ix.getX(i + 2) : i + 2];
      if (a === b || b === c || a === c) continue;
      const least = Math.min(a, b, c);
      const most = Math.max(a, b, c);
      const key = (least * 8192 + (a + b + c - least - most)) * 8192 + most;
      if (seen.has(key)) continue;
      seen.add(key);
      index.push(a, b, c);
    }
  });

  // A few of each will do to say where they are, and which way they face.
  // Laid out flat, as this is gone through for every pose: a point, its
  // normal, and then the bones that carry it.
  const n = members.length;
  const until = new Uint32Array(n);
  const points: number[] = [];
  const carried: number[] = [];
  // And how the clothes are carried by someone lying back.
  const laid: number[] = [];
  const lies = takes.some((t) => t.laid);
  const loose = sources.map(({ part, g }) =>
    lies && part === "cloth" ? lying(kit, g) : g,
  );
  members.forEach(({ source, of }, k) => {
    const { position, normal, skinIndex, skinWeight } =
      sources[source].g.attributes;
    const every = Math.ceil(of.length / 4);
    const some = of.filter((_, i) => i % every === 0);
    for (const i of some) {
      points.push(position.getX(i), position.getY(i), position.getZ(i));
      points.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      const back = loose[source].attributes;
      for (let q = 0; q < 4; q++) {
        carried.push(
          skinIndex.getComponent(i, q),
          skinWeight.getComponent(i, q) / some.length,
        );
        laid.push(
          back.skinIndex.getComponent(i, q),
          back.skinWeight.getComponent(i, q) / some.length,
        );
      }
    }
    until[k] = points.length / 6;
  });
  const at = new Float32Array(points);
  const upright = new Float32Array(carried);
  const lain = new Float32Array(laid);

  const FRAMES = takes.reduce((a, t) => a + t.frames, 0);
  const data = new Float32Array(n * FRAMES * 4);
  const bone: Record<string, Object3D> = {};
  kit.scene.traverse((o) => {
    bone[o.name] ??= o;
  });
  const joints = kit.legs.at.map(() => new Vector3());
  const turned = new Vector3();
  const mixer = new AnimationMixer(kit.scene);
  let row = 0;
  /** One pose. The body is left as it was after each. */
  const bake = (take: Take, share: number, line: number) => {
    const clip = kit.clips.find((c) => c.name === take.clip);
    if (clip) {
      mixer.clipAction(clip).reset().play();
      mixer.setTime(clip.duration * share);
      take.hold?.({ model: kit.scene, bone }, share);
    }
    kit.scene.updateMatrixWorld(true);
    const moved = posedBones(body);
    mixer.stopAllAction();
    kit.scene.updateMatrixWorld(true);
    kit.legs.at.forEach((q, i) => {
      joints[i].copy(q).applyMatrix4(moved[kit.legs.bones[i]]);
    });
    const by = take.laid ? lain : upright;
    let i = 0;
    for (let k = 0; k < n; k++) {
      p.set(0, 0, 0);
      turned.set(0, 0, 0);
      for (; i < until[k]; i++) {
        const o = i * 6;
        const [x, y, z] = [at[o], at[o + 1], at[o + 2]];
        const [nx, ny, nz] = [at[o + 3], at[o + 4], at[o + 5]];
        for (let q = i * 8; q < i * 8 + 8; q += 2) {
          const w = by[q + 1];
          if (w <= 0) continue;
          const e = moved[by[q]].elements;
          p.x += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
          p.y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
          p.z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
          turned.x += w * (e[0] * nx + e[4] * ny + e[8] * nz);
          turned.y += w * (e[1] * nx + e[5] * ny + e[9] * nz);
          turned.z += w * (e[2] * nx + e[6] * ny + e[10] * nz);
        }
      }
      if (!take.laid) giveWay(p, fit, k * 4, joints, kit.legs.skirt);
      const o = (line * n + k) * 4;
      p.toArray(data, o);
      data[o + 3] = packed(turned);
    }
  };
  const steps: (() => void)[] = takes.flatMap((take) =>
    Array.from({ length: take.frames }, (_, f) => {
      const line = row++;
      return () => bake(take, f / take.frames, line);
    }),
  );

  const poses = new DataTexture(data, n, FRAMES, RGBAFormat, FloatType);
  poses.minFilter = NearestFilter;
  poses.magFilter = NearestFilter;
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new Float32BufferAttribute(new Float32Array(n * 3), 3),
  );
  // The shader reads its normals with the poses, but without any here three
  // would shade every face flat.
  g.setAttribute("normal", new BufferAttribute(new Int8Array(n * 3), 3, true));
  g.setAttribute("aWhat", new Float32BufferAttribute(what, 2));
  g.setAttribute("aFit", new Float32BufferAttribute(fit, 4));
  g.setAttribute("aFace", new Float32BufferAttribute(face, 3));
  g.setIndex(index);
  steps.push(() => {
    poses.needsUpdate = true;
  });
  return { geometry: g, poses, steps };
}
export type Carved = ReturnType<typeof carve>;

/**
 * A long skirt and the back of a cloak give way to the legs: what the shader
 * does for the full bodies (cloth.ts), for those on foot.
 */
function giveWay(
  p: Vector3,
  fit: number[],
  k: number,
  joints: Vector3[],
  skirt: number,
) {
  const fy = fit[k + 1];
  const fz = fit[k + 2];
  const piece = fit[k + 3];
  const gown = piece > 0 ? false : skirt > 0 && fy < 0.54 && fy > 0;
  const cloak = piece > 2.95 && piece < 4.2 && fy < 0.6;
  if (!gown && !cloak) return;
  for (const leg of [0, 3]) {
    const hip = joints[leg];
    const knee = joints[leg + 1];
    const ankle = joints[leg + 2];
    const a = p.y > knee.y ? hip : knee;
    const b = p.y > knee.y ? knee : ankle;
    const t = Math.min(1, Math.max(0, (a.y - p.y) / Math.max(a.y - b.y, 0.05)));
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    if (gown) {
      const by =
        Math.exp(-(((p.x - x) / 0.2) ** 2)) * (1 - smooth(0.42, 0.54, fy));
      const heel = 0.05 * (1 - smooth(ankle.y, ankle.y + 0.2, p.y));
      const front = Math.max(0, z + 0.095 - p.z) * smooth(-0.02, 0.05, fz);
      const back = Math.max(0, p.z - (z - 0.095 - heel)) * smooth(0, 0.07, -fz);
      p.z += (Math.min(front, 0.45) - Math.min(back, 0.62)) * by;
    } else {
      const low = 1 - smooth(0.38, 0.6, fy);
      const thick = 0.1 + 0.035 * smooth(ankle.y, hip.y, p.y) + skirt * low;
      const by =
        Math.exp(-(((p.x - x) / (0.15 + skirt * 1.5)) ** 2)) *
        smooth(0, 0.3, low);
      p.z -= Math.min(0.4, Math.max(0, p.z - (z - thick))) * by;
    }
  }
}

/** A direction in one number: its place on an unfolded octahedron. */
function packed(n: Vector3) {
  const s = Math.abs(n.x) + Math.abs(n.y) + Math.abs(n.z) || 1;
  let x = n.x / s;
  let y = n.y / s;
  if (n.z < 0) {
    const was = x;
    x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1);
    y = (1 - Math.abs(was)) * (y < 0 ? -1 : 1);
  }
  const put = (v: number) => Math.round((v * 0.5 + 0.5) * 1023);
  return put(x) * 1024 + put(y);
}

/**
 * How a figure moves: GLSL that sets `bAt` and `bNormal`, in the body's own
 * frame, from the rows of poses (`bRow`, `bUp`) and the instance's numbers.
 */
export type Stage = {
  key: string;
  declare?: string;
  pose: string;
  uniforms?: Record<string, { value: unknown }>;
};

/** A pose at a time, and the next of its clip after it, round and round. */
export function playing(counts: readonly number[], starts: number[]): Stage {
  const n = counts.length;
  return {
    key: `${counts.join()} ${starts.join()}`,
    pose: `const int bStarts[${n}] = int[${n}](${starts.join(", ")});
const int bCounts[${n}] = int[${n}](${counts.join(", ")});
int bStart = bStarts[int(iDo.y + 0.5)];
int bCount = bCounts[int(iDo.y + 0.5)];
float bTime = fract(iDo.x) * float(bCount);
int bFrom = int(bTime) % bCount;
vec4 bA = bRow(bStart + bFrom);
vec4 bB = bRow(bStart + (bFrom + 1) % bCount);
bNormal = mix(bTurned(bA.w), bTurned(bB.w), fract(bTime));
bAt = mix(bA.xyz, bB.xyz, fract(bTime));`,
  };
}
const inStreet = (kit: Kit) => {
  const has = posesOf(kit);
  return playing(
    POSES.map(([, n]) => n),
    POSES.map((_, i) =>
      POSES.slice(0, i).reduce((s, [, n], k) => s + (has[k] ? n : 0), 0),
    ),
  );
};

function material(poses: DataTexture, stage: Stage) {
  const m = new MeshStandardMaterial({ roughness: 0.92, side: DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.bPoses = { value: poses };
    Object.assign(shader.uniforms, stage.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute vec2 aWhat;
attribute vec4 aFit;
attribute vec3 aFace;
attribute vec4 iAt;
attribute vec4 iDo;
attribute vec4 iCloth;
attribute vec4 iCloak;
attribute vec4 iSkin;
attribute vec4 iHair;
attribute vec4 iDye;
uniform highp sampler2D bPoses;
varying vec4 bFit;
varying vec3 bFace;
varying vec3 bBase;
varying vec4 bDye;
varying vec4 bHair;
varying vec2 bWhat;
vec3 bTurned(float packedUp) {
  vec2 e = vec2(floor(packedUp / 1024.0), mod(packedUp, 1024.0)) / 1023.0 * 2.0 - 1.0;
  vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0);
  return normalize(v);
}
vec4 bRow(int row) { return texelFetch(bPoses, ivec2(gl_VertexID, row), 0); }
bool bHas(float mark) { return mod(floor(iCloak.w / mark), 2.0) > 0.5; }
${stage.declare ?? ""}`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `vec3 bAt;
vec3 bNormal;
{
${stage.pose}
}
float bCos = cos(iAt.w);
float bSin = sin(iAt.w);
vec3 objectNormal = vec3(bNormal.x * bCos + bNormal.z * bSin, bNormal.y, bNormal.z * bCos - bNormal.x * bSin);`,
      )
      .replace(
        "#include <begin_vertex>",
        `bAt *= vec3(iDo.z, iDo.w, iDo.z);
float part = aWhat.x;
bool hidden = (part > 2.5 && part < 3.5 && !bHas(1.0)) || (part > 3.5 && part < 4.5 && !bHas(2.0))
  || (part > 4.5 && part < 5.5 && !bHas(8.0)) || (part > 5.5 && !bHas(16.0));
if (hidden) bAt = vec3(0.0);
vec3 transformed = iAt.xyz + vec3(bAt.x * bCos + bAt.z * bSin, bAt.y, bAt.z * bCos - bAt.x * bSin);
bFit = aFit;
bFace = aFace;
bWhat = vec2(part, bHas(4.0) ? 1.0 : 0.0);
bDye = vec4(iDye.rgb, iCloth.w);
bHair = vec4(iHair.rgb, bHas(32.0) ? 1.0 : 0.0);
bBase = part < 0.5 ? iSkin.rgb : part < 1.5 ? iCloth.rgb : part < 2.5 ? iHair.rgb
  : part < 4.5 ? iCloak.rgb : part < 5.5 ? vec3(0.255, 0.182, 0.103) : vec3(0.57, 0.375, 0.127);
bBase *= aWhat.y;`,
      )
      // Cut this coarse, skin would show through cloth and cloth through a
      // cloak: what is worn over another counts as a little nearer the eye.
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
float bOver = part < 0.5 ? 0.0 : part < 1.5 ? 0.04 : part < 2.5 ? 0.012 : part < 3.5 ? 0.085 : 0.05;
vec4 bNear = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + bOver, 1.0);
gl_Position.z = bNear.z / bNear.w * gl_Position.w;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec4 bFit;
varying vec3 bFace;
varying vec3 bBase;
varying vec4 bDye;
varying vec4 bHair;
varying vec2 bWhat;
float bBand(float off, float wide) {
  float px = fwidth(off) + 1e-5;
  return clamp((wide - abs(off)) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * wide / px);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `diffuseColor.rgb = bBase;
if (bWhat.x < 0.5) {
  if (bFace.y > -0.04 && bFace.z > 0.02) {
    float x = abs(bFace.x);
    float eye = 1.0 - smoothstep(0.55, 1.0, length(vec2(x - 0.034, bFace.y - 0.102) / vec2(0.019, 0.011)));
    float brow = 1.0 - smoothstep(0.6, 1.0, length(vec2(x - 0.035, bFace.y - 0.121) / vec2(0.026, 0.007)));
    float jaw = bWhat.y * (1.0 - smoothstep(0.035, 0.055, bFace.y));
    float lips = 1.0 - smoothstep(0.6, 1.0, length(vec2(x, bFace.y - 0.034) / vec2(0.024, 0.008)));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.55, 0.52), lips);
    diffuseColor.rgb = mix(diffuseColor.rgb, bHair.rgb, max(jaw * (1.0 - lips), max(brow * 0.8, eye * 0.65)));
  }
  float shod = 1.0 - smoothstep(0.0, 0.004, bFit.y - (bHair.w > 0.5 ? 0.1 : 0.022));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.052, 0.027), shod);
} else if (bWhat.x < 1.5) {
  float side = abs(bFit.x);
  float mark = 0.0;
  if (bFit.w > 1.95) diffuseColor.rgb = vec3(0.07, 0.035, 0.02);
  else if (bDye.w > 0.5) {
    if (bFit.w > 0.5) mark = bBand(bFit.w - 1.77, 0.07);
    else if (bDye.w < 1.5) mark = bBand(side - 0.05, 0.0075);
    else if (bDye.w < 2.5) mark = max(bBand(side - 0.045, 0.004) * step(0.64, bFit.y),
      1.0 - smoothstep(0.022, 0.027, length(vec2(side - 0.066, bFit.y - 0.385))));
    else mark = max(bBand(bFit.y - 0.34, 0.011), smoothstep(0.822, 0.826, bFit.y));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, bDye.rgb, mark * 0.9);
}`,
      );
  };
  m.customProgramCacheKey = () => `bystanders ${stage.key}`;
  return m;
}

/** Everything one person looks like, as the numbers the shader wants. */
export type Appearance = Float32Array;
export const appearance = () => new Float32Array(LOOKS);

/** Someone's look as those numbers, with a felt cap (0) or a straw hat (1). */
export function numbersOf(look: Look, hat = -1): Appearance {
  const out = appearance();
  const skin = TONES[look.skin] ?? TONES[1];
  look.cloth.toArray(out, 0);
  out[3] = TRIM[look.trim ?? "plain"];
  look.cloak?.toArray(out, 4);
  out[7] =
    (look.cloak ? WEARS.cloak : 0) +
    (look.veil ? WEARS.veil : 0) +
    (look.beard ? WEARS.beard : 0) +
    (hat === 0 ? WEARS.cap : hat === 1 ? WEARS.straw : 0) +
    (look.shoes === "boots" ? WEARS.boots : 0);
  skin.toArray(out, 8);
  // As dark as the texture of the full bodies' hair leaves it.
  ink.set(look.hairColor).multiplyScalar(0.42).toArray(out, 12);
  (look.dye ?? UNDYED).toArray(out, 16);
  return out;
}
const TRIM = { plain: 0, stripes: 1, roundels: 2, bands: 3 };
const TONES = SKIN_TONES.map((c) => new Color(c));
const UNDYED = new Color("#7a2f24");
const ink = new Color();

/** All of one kind of body, drawn together; `most` at a time. */
export function bystanders(
  kit: Kit,
  most: number,
  { geometry, poses, steps }: Carved,
  stage = inStreet(kit),
) {
  const g = new InstancedBufferGeometry();
  g.setIndex(geometry.index);
  for (const [name, at] of Object.entries(geometry.attributes))
    g.setAttribute(name, at);
  const rows = INSTANCED.map(([name, size]) => {
    const at = new InstancedBufferAttribute(
      new Float32Array(most * size),
      size,
    );
    at.setUsage(DynamicDrawUsage);
    g.setAttribute(name, at);
    return at;
  });
  g.instanceCount = 0;
  const mesh = new Mesh(g, material(poses, stage));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  let n = 0;
  return {
    mesh,
    /** What is still to be done before they can be shown, a pose at a time. */
    steps,
    begin() {
      n = 0;
    },
    /** One more: where they are, what they do and how far through it. */
    add(
      x: number,
      y: number,
      z: number,
      yaw: number,
      phase: number,
      /** Which of the stage's doings; in the street, a `Doing`. */
      doing: number,
      broad: number,
      tall: number,
      look: Appearance,
    ) {
      if (n >= most) return;
      rows[0].setXYZW(n, x, y, z, yaw);
      rows[1].setXYZW(n, phase, doing, broad, tall);
      for (let r = 0; r < LOOKS / 4; r++) {
        const { array } = rows[r + 2];
        for (let k = 0; k < 4; k++) array[n * 4 + k] = look[r * 4 + k];
      }
      n++;
    },
    end() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      if (n)
        for (const r of rows) {
          r.clearUpdateRanges();
          r.addUpdateRange(0, n * 4);
          r.needsUpdate = true;
        }
    },
    dispose() {
      g.dispose();
      poses.dispose();
      mesh.material.dispose();
    },
  };
}
export type Bystanders = ReturnType<typeof bystanders>;

/** A hat's points, set on the head they are made for. */
export function onHead(g: BufferGeometry, kit: Kit, up: number) {
  const out = g.clone();
  out.translate(kit.head.at.x, kit.head.at.y + up, kit.head.at.z + 0.012);
  return ride(out, kit.bones.indexOf("Head"));
}
