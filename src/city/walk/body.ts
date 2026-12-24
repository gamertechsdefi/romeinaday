/**
 * Bodies for the streets: the two CC0 characters by Quaternius (built by
 * scripts/build-citizen.mjs), dressed in tunics fitted to them here, and given
 * a skin tone, a hairstyle and a cloth colour. The walker wears one
 * (Citizen.tsx); the townspeople near the walker wear the rest
 * (Townspeople.tsx). Everything heavy (cloth geometry, materials, clips) is
 * made once and shared.
 */
import {
  type AnimationClip,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Material,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
  Vector3,
} from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { SKIN_TONES } from "../people/agents";

/** Bundled, so each has its contents in its name and browsers can keep it. */
export const CITIZEN_URL = new URL("./models/citizen.glb", import.meta.url)
  .href;
export const CITIZEN_FEMALE_URL = new URL(
  "./models/citizen-female.glb",
  import.meta.url,
).href;

export type Sex = "male" | "female";

/** Natural ground speed of each clip, metres per second, from its root motion. */
export const WALK_CLIP = 0.97;
export const JOG_CLIP = 5.36;

export const HAIRS: Record<Sex, string[]> = {
  male: ["Hair_SimpleParted", "Hair_Buzzed"],
  female: ["Hair_Buns", "Hair_Long"],
};
const BEARD = "Hair_Beard";

/** Undyed wool, and the narrow stripes (clavi) and belt. */
export const WOOL = new Color("#e6dcc4");
const CLAVUS = new Color("#7a2f24");
const BELT = new Color("#4a3426");

/** Browns and black, and grey; the pack's grey hair texture is made to be tinted. */
export const HAIR_COLORS = [
  "#5a3f2c",
  "#3a2a20",
  "#1f1813",
  "#6e4a2e",
  "#8a8178",
];

/**
 * The skin textures are of a mid tone (SKIN_TONES[1]); the others are made by
 * scaling it.
 */
const BASE_TONE = new Color(SKIN_TONES[1]);

/** Bones the tunic hangs from: the trunk and the tops of the legs. */
const TRUNK = /^(pelvis|spine_0[123]|clavicle_[lr]|thigh_[lr])$/;

/** Shares of the body's height: the hips, where the cloth starts to hang. */
const HIP = 0.54;

/** A knee-length tunic for men; for women a long one, to the ankles. */
const RINGS: Record<Sex, number[]> = {
  male: [
    0.835, 0.81, 0.77, 0.72, 0.665, 0.61, 0.575, 0.54, 0.5, 0.46, 0.41, 0.36,
    0.315,
  ],
  female: [
    0.835, 0.81, 0.77, 0.72, 0.665, 0.61, 0.575, 0.54, 0.5, 0.46, 0.41, 0.36,
    0.31, 0.25, 0.19, 0.13, 0.075,
  ],
};

/**
 * How much of the hem hangs from the hips rather than following the thighs:
 * enough to keep it from splitting between striding legs, little enough to
 * come forward over the knees when seated. A long skirt hangs more.
 */
const HANG: Record<Sex, number> = { male: 0.35, female: 0.6 };

/** How much the skirt widens below the hips, per share of height. */
const FLARE: Record<Sex, number> = { male: 0.5, female: 0.9 };

/**
 * Cloth fitted to the body in its rest pose: rings of the trunk's own girth
 * from the shoulders down, a little looser, hanging straight below the hips.
 * Each vertex takes the bone weights of the body nearest to it, so the cloth
 * moves with the trunk and swings with the legs. Vertex colours are white
 * where the material's colour should show (it is the dye) and darker for the
 * stripes and the belt.
 */
function tailor(body: SkinnedMesh, sex: Sex) {
  const g = body.geometry;
  const pos = g.attributes.position;
  const skinIndex = g.attributes.skinIndex;
  const skinWeight = g.attributes.skinWeight;
  const bones = body.skeleton.bones;
  const trunk = bones.map((b) => TRUNK.test(b.name));
  const pelvis = bones.findIndex((b) => b.name === "pelvis");
  const rings = RINGS[sex];
  const hang = HANG[sex];
  const hem = rings[rings.length - 1];

  // The trunk's vertices: those mostly carried by a trunk bone.
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const pts: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    let best = 0;
    let bone = -1;
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w > best) {
        best = w;
        bone = skinIndex.getComponent(i, k);
      }
    }
    if (bone >= 0 && trunk[bone]) pts.push(i);
  }
  const H = maxY - minY;
  const at = (f: number) => minY + f * H;

  const SEG = 32;
  const margin = 0.02 * H;
  const band = 0.025 * H;

  // Centre of the trunk, front to back and side to side.
  let cx = 0;
  let cz = 0;
  for (const i of pts) {
    cx += pos.getX(i);
    cz += pos.getZ(i);
  }
  cx /= pts.length;
  cz /= pts.length;

  const radius: number[][] = rings.map((f) => {
    const y = at(f);
    const r = new Array<number>(SEG).fill(0);
    for (const i of pts) {
      if (Math.abs(pos.getY(i) - y) > band) continue;
      const dx = pos.getX(i) - cx;
      const dz = pos.getZ(i) - cz;
      const a = Math.atan2(dx, dz);
      const bin = Math.round(((a + Math.PI) / (Math.PI * 2)) * SEG) % SEG;
      const d = Math.hypot(dx, dz);
      for (const k of [bin - 1, bin, bin + 1]) {
        const j = (k + SEG) % SEG;
        r[j] = Math.max(r[j], d);
      }
    }
    // Fill any empty direction from its neighbours, then smooth round.
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < SEG; j++) {
        if (r[j] > 0) continue;
        r[j] = Math.max(r[(j + 1) % SEG], r[(j + SEG - 1) % SEG]);
      }
    }
    return r.map(
      (_, j) =>
        (r[(j + SEG - 1) % SEG] + 2 * r[j] + r[(j + 1) % SEG]) / 4 + margin,
    );
  });
  // The neckline draws in over the shoulders.
  for (let j = 0; j < SEG; j++) radius[0][j] = radius[1][j] * 0.55;
  // Below the hips the cloth hangs, flaring a little, and does not hug the legs.
  const hip = rings.indexOf(HIP);
  for (let k = hip + 1; k < rings.length; k++) {
    const flare = 1 + (HIP - rings[k]) * FLARE[sex];
    for (let j = 0; j < SEG; j++) {
      radius[k][j] = Math.max(radius[k][j], radius[hip][j] * flare);
    }
  }

  // Men's tunics have the clavi and a belt at the waist; women's long tunics
  // are plain, girdled under the bust.
  const beltAt = sex === "male" ? 0.61 : 0.72;
  const n = rings.length * SEG;
  const position = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const index16 = new Uint16Array(n * 4);
  const weight = new Float32Array(n * 4);
  const white = new Color(1, 1, 1);
  const stripe = CLAVUS.clone().multiplyScalar(1 / WOOL.r);
  const c = new Color();
  for (let k = 0; k < rings.length; k++) {
    for (let j = 0; j < SEG; j++) {
      const v = k * SEG + j;
      const a = (j / SEG) * Math.PI * 2 - Math.PI;
      const x = cx + Math.sin(a) * radius[k][j];
      const z = cz + Math.cos(a) * radius[k][j];
      const y = at(rings[k]);
      position.set([x, y, z], v * 3);

      const side = Math.abs(Math.sin(a));
      const clavus =
        sex === "male" && side > 0.3 && side < 0.42 && rings[k] > HIP;
      const belt = Math.abs(rings[k] - beltAt) < 0.01;
      c.copy(belt ? BELT : clavus ? stripe : white);
      color.set([c.r, c.g, c.b], v * 3);

      // Weights from the nearest trunk vertices, by inverse distance.
      const near: [number, number][] = [];
      for (const i of pts) {
        const d = Math.hypot(pos.getX(i) - x, pos.getY(i) - y, pos.getZ(i) - z);
        if (near.length < 6) near.push([d, i]);
        else if (d < near[5][0]) near[5] = [d, i];
        else continue;
        near.sort((p, q) => p[0] - q[0]);
      }
      const acc = new Map<number, number>();
      for (const [d, i] of near) {
        const s = 1 / (d + 1e-4);
        for (let q = 0; q < 4; q++) {
          const w = skinWeight.getComponent(i, q) * s;
          if (w <= 0) continue;
          const bone = skinIndex.getComponent(i, q);
          acc.set(bone, (acc.get(bone) ?? 0) + w);
        }
      }
      // The skirt follows the legs only part way: the rest hangs from the hips.
      let total = 0;
      for (const w of acc.values()) total += w;
      if (rings[k] < HIP && pelvis >= 0) {
        const h = Math.min(hang, ((HIP - rings[k]) / (HIP - hem)) * hang);
        for (const [b, w] of acc) acc.set(b, (w / total) * (1 - h));
        acc.set(pelvis, (acc.get(pelvis) ?? 0) + h);
      }
      const top = [...acc.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4);
      const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
      top.forEach(([b, w], q) => {
        index16[v * 4 + q] = b;
        weight[v * 4 + q] = w / sum;
      });
    }
  }

  const idx: number[] = [];
  for (let k = 0; k < rings.length - 1; k++) {
    for (let j = 0; j < SEG; j++) {
      const a = k * SEG + j;
      const b = k * SEG + ((j + 1) % SEG);
      const d = (k + 1) * SEG + j;
      const e = (k + 1) * SEG + ((j + 1) % SEG);
      idx.push(a, d, b, b, d, e);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setAttribute("skinIndex", new BufferAttribute(index16, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(weight, 4));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

/** The body's own mesh: the largest skinned mesh that is not hair. */
function bodyOf(model: Object3D) {
  let body: SkinnedMesh | null = null;
  model.traverse((o) => {
    const s = o as SkinnedMesh;
    if (!s.isSkinnedMesh || s.name.startsWith("Hair_")) return;
    if (
      !body ||
      s.geometry.attributes.position.count >
        body.geometry.attributes.position.count
    ) {
      body = s;
    }
  });
  return body as SkinnedMesh | null;
}

/** Everything one body file gives, made ready once. */
export type Kit = {
  sex: Sex;
  scene: Object3D;
  clips: AnimationClip[];
  tunic: BufferGeometry | null;
};

const kits = new WeakMap<Object3D, Kit>();

/**
 * A kit from a loaded body file. The woman's file has no clips: she plays the
 * man's (`clips`), keeping her own bone lengths, with his hip movements scaled
 * to her height.
 */
export function kitFor(scene: Object3D, sex: Sex, clips: AnimationClip[]) {
  let kit = kits.get(scene);
  if (kit) return kit;
  const body = bodyOf(scene);
  let own = clips;
  if (sex === "female") {
    const ratio = hipHeight(scene) / (manHips ?? hipHeight(scene));
    own = clips.map((clip) => {
      const c = clip.clone();
      c.tracks = c.tracks.filter(
        (t) => t.name.endsWith(".quaternion") || t.name === "pelvis.position",
      );
      for (const t of c.tracks) {
        if (t.name !== "pelvis.position") continue;
        for (let i = 0; i < t.values.length; i++) t.values[i] *= ratio;
      }
      return c;
    });
  } else {
    manHips = hipHeight(scene);
  }
  kit = { sex, scene, clips: own, tunic: body ? tailor(body, sex) : null };
  kits.set(scene, kit);
  return kit;
}

/** The man's pelvis height at rest, for scaling his clips to the woman. */
let manHips: number | null = null;

const v = new Vector3();
function hipHeight(scene: Object3D) {
  scene.updateMatrixWorld(true);
  const pelvis = scene.getObjectByName("pelvis");
  return pelvis ? pelvis.getWorldPosition(v).y : 1;
}

/** How someone looks. */
export type Look = {
  /** The dye of their clothes. */
  cloth: Color;
  /** 0..5, light to dark (SKIN_TONES). */
  skin: number;
  /** A name from HAIRS. */
  hair: string;
  hairColor: string;
  beard: boolean;
  /** No tunic: just the loincloth (a gladiator in training). */
  bare?: boolean;
};

const cache = new Map<string, Material>();
function shared<T extends Material>(key: string, make: () => T) {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    cache.set(key, m);
  }
  return m;
}

/**
 * A new copy of the kit's body, dressed. Its materials are shared with every
 * other body that looks alike, so don't change them; nor dispose them.
 */
export function dress(kit: Kit, look: Look, shadows = true) {
  const model = clone(kit.scene) as Object3D;
  const body = bodyOf(model);
  model.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.userData.bare = m.material;
    // Eyes and brows are too small to cast a shadow worth its cost.
    m.castShadow = shadows && (m === body || m.name.startsWith("Hair_"));
    m.receiveShadow = true;
  });
  if (body && kit.tunic) {
    const tunic = new SkinnedMesh(kit.tunic, body.material);
    tunic.name = "tunic";
    tunic.bind(body.skeleton, body.bindMatrix);
    tunic.castShadow = shadows;
    tunic.receiveShadow = true;
    body.parent?.add(tunic);
  }
  model.userData.body = body;
  restyle(model, look);
  return model;
}

/** Change how a body from `dress` looks: its skin, hair and clothes. */
export function restyle(model: Object3D, look: Look) {
  const body = model.userData.body as SkinnedMesh | null;
  const hairs = [look.hair, look.beard ? BEARD : ""];
  model.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const bare = m.userData.bare as MeshStandardMaterial | undefined;
    if (m.name === "tunic") {
      m.visible = !look.bare;
      const hex = look.cloth.getHexString();
      m.material = shared(
        `cloth:${hex}`,
        () =>
          new MeshStandardMaterial({
            color: look.cloth,
            vertexColors: true,
            roughness: 0.95,
            side: DoubleSide,
          }),
      );
    } else if (!bare) {
      return;
    } else if (m.name.startsWith("Hair_") || bare.name.startsWith("MI_Hair")) {
      // Hairstyles, and the brows, which share the hair's material.
      if (m.name.startsWith("Hair_")) m.visible = hairs.includes(m.name);
      m.material = shared(`hair:${bare.uuid}:${look.hairColor}`, () => {
        const c = bare.clone();
        c.color.set(look.hairColor);
        return c;
      });
    } else if (m === body) {
      m.material = shared(`skin:${bare.uuid}:${look.skin}`, () => {
        const c = bare.clone();
        const tone = new Color(SKIN_TONES[look.skin] ?? SKIN_TONES[1]);
        c.color.setRGB(
          tone.r / BASE_TONE.r,
          tone.g / BASE_TONE.g,
          tone.b / BASE_TONE.b,
        );
        return c;
      });
    }
  });
}

/** The height of the head bone at rest, for sizing one body against another. */
export function headHeight(kit: Kit) {
  kit.scene.updateMatrixWorld(true);
  const head = kit.scene.getObjectByName("Head");
  return head ? head.getWorldPosition(v).y : 1.6;
}

/** Set whether a dressed body's meshes are culled by the camera's view. */
export function cullable(model: Object3D, on: boolean) {
  model.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) m.frustumCulled = on;
  });
}
