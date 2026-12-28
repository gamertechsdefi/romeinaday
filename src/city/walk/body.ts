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
  BufferGeometry,
  Color,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  Quaternion,
  SkinnedMesh,
  Vector3,
} from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { SKIN_TONES } from "../people/agents";
import { CHILD_MARKS, HEAD, makeChild } from "./child";
import { cutCloak } from "./cloak";
import {
  eyes,
  type Guards,
  garment,
  type Legs,
  locks,
  type Shoes,
  skin,
  type Trim,
} from "./cloth";
import { FACES, type Face, faceWarp, MARKS, type Marks } from "./faces";
import {
  bound,
  CUTS,
  grow,
  type Head,
  longBeard,
  refit,
  skullOf,
  veil,
} from "./hair";
import { bend, ride, settle, skinned } from "./shape";
import { type Measure, type Sex, tailor } from "./tailor";

/** Bundled, so each has its contents in its name and browsers can keep it. */
export const CITIZEN_URL = new URL("./models/citizen.glb", import.meta.url)
  .href;
export const CITIZEN_FEMALE_URL = new URL(
  "./models/citizen-female.glb",
  import.meta.url,
).href;

export type { Sex };

/** Natural ground speed of each clip, metres per second, from its root motion. */
export const WALK_CLIP = 0.97;
export const JOG_CLIP = 5.36;

/** The first two of each come with the characters; hair.ts makes the rest. */
export const HAIRS: Record<Sex, string[]> = {
  male: [
    "Hair_SimpleParted",
    "Hair_Buzzed",
    "Hair_Forward",
    "Hair_Curls",
    "Hair_Shaggy",
    "Hair_Receding",
  ],
  female: [
    "Hair_Buns",
    "Hair_Long",
    "Hair_Knot",
    "Hair_Plait",
    "Hair_Waves",
    "Hair_Curls",
  ],
};
/** Beards by length; none at 0. */
const BEARDS = ["", "Hair_Beard", "Hair_LongBeard"];

/** Undyed wool, the madder red of its stripes, and belt leather. */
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

/** Everything one body gives, made ready once. */
export type Kit = {
  sex: Sex;
  child: boolean;
  /** The body, eyes and brows, bare, in its rest pose. */
  scene: Object3D;
  clips: AnimationClip[];
  tunic: BufferGeometry | null;
  /** Its legs, which a cloak falls behind. */
  legs: Legs;
  measure: Measure;
  /** From the soles to the crown, metres. */
  stature: number;
  head: Head;
  bones: string[];
  /** The hair's own texture. */
  mane: MeshStandardMaterial | null;
  /** Everything on the head by name, before a face is given to it. */
  parts: Map<string, BufferGeometry>;
  /** A loincloth and a charioteer's straps, for those who wear them. */
  extras: Record<"wrap" | "straps", () => BufferGeometry> | null;
  /** What is made when first asked for. */
  make: Record<string, () => BufferGeometry | null>;
  /** The cloak, a little at a time. */
  cutting: (() => ReturnType<typeof cutCloak>) | null;
  faces: Face[];
  marks: Marks;
  /** Parts as each face has them. */
  faced: Map<string, BufferGeometry>;
};

const kits = new WeakMap<Object3D, Kit>();
const childKits = new WeakMap<Object3D, Kit>();
const BODY = "body";

/** A kit from a body that has been settled, and is this one's to alter. */
function kitOf(
  scene: Object3D,
  sex: Sex,
  clips: AnimationClip[],
  child: boolean,
): Kit {
  const body = bodyOf(scene);
  const parts = new Map<string, BufferGeometry>();
  let mane: MeshStandardMaterial | null = null;
  for (const m of skinned(scene)) {
    parts.set(m === body ? BODY : m.name, m.geometry);
    if (!m.name.startsWith("Hair_")) continue;
    mane = m.material as MeshStandardMaterial;
    m.removeFromParent();
  }
  const at = (name: string) =>
    scene.getObjectByName(name)?.getWorldPosition(new Vector3()) ??
    new Vector3();
  body?.geometry.computeBoundingBox();
  const bones = body?.skeleton.bones.map((b) => b.name) ?? [];
  const kit: Kit = {
    sex,
    child,
    scene,
    clips,
    // The shoulders of these bodies are at the same share of their height.
    ...(body
      ? cutFor(
          parts,
          body,
          sex,
          child ? at("neck_01").y / NECK_SHARE : undefined,
        )
      : {
          tunic: null,
          measure: { base: 0, height: 1 },
          extras: null,
        }),
    stature: body?.geometry.boundingBox?.max.y ?? 1,
    head: { at: at("Head"), scale: child ? HEAD : 1 },
    legs: {
      bones: LEGS.map((n) => bones.indexOf(n)),
      at: LEGS.map(at),
      skirt: sex === "female" ? 0.07 : 0,
    },
    bones,
    mane,
    parts,
    make: {},
    cutting: null,
    faces: FACES[child ? "child" : sex],
    marks: child ? CHILD_MARKS : MARKS[sex],
    faced: new Map(),
  };
  const { tunic } = kit;
  if (body && tunic && !child)
    kit.cutting = () => cutCloak(scene, body, tunic, sex, clips, kit.measure);
  kit.make.cloak = () => {
    const work = kit.cutting?.();
    if (!work) return null;
    let cut = work.next();
    while (!cut.done) cut = work.next();
    return cut.value;
  };
  if (sex === "male" && !child) Object.assign(kit.make, kit.extras);
  const riding = (g: BufferGeometry) => ride(g, kit.bones.indexOf("Head"));
  const from = (name: string, to: (g: BufferGeometry) => BufferGeometry) => {
    const g = part(kit, name);
    return g && riding(to(g));
  };
  const { head } = kit;
  const buns = "Hair_Buns";
  if (parts.has(buns)) {
    const plain = "Hair_Plain";
    kit.make[plain] = () => from(buns, (g) => bound(g, head, "plain"));
    kit.make.Hair_Knot = () => from(buns, (g) => bound(g, head, "knot"));
    kit.make.Hair_Plait = () => from(buns, (g) => bound(g, head, "plait"));
    for (const name of ["Hair_Waves", "Hair_Curls"])
      kit.make[name] = () =>
        from(plain, (g) =>
          grow(
            g,
            head,
            CUTS[name],
            name === "Hair_Waves" ? part(kit, buns) : null,
          ),
        );
  } else {
    for (const name of [
      "Hair_Forward",
      "Hair_Curls",
      "Hair_Shaggy",
      "Hair_Receding",
    ])
      kit.make[name] = () =>
        from("Hair_Buzzed", (g) => grow(g, head, CUTS[name]));
    kit.make.Hair_LongBeard = () =>
      from("Hair_Beard", (g) => longBeard(g, head));
  }
  kit.make.veil = () =>
    veil(head, kit.measure, {
      head: kit.bones.indexOf("Head"),
      neck: kit.bones.indexOf("neck_01"),
      chest: kit.bones.indexOf("spine_03"),
    });
  return kit;
}

/** Hair whose colours are its own, not the characters' texture. */
const GROWN = new Set(Object.keys(CUTS));

/** Clothes for a body, and the body as it shows in them. */
function cutFor(
  parts: Map<string, BufferGeometry>,
  ...how: Parameters<typeof tailor>
) {
  const { limbs, ...rest } = tailor(...how);
  parts.set("limbs", limbs);
  return rest;
}

const LEGS = ["l", "r"].flatMap((s) =>
  ["thigh", "calf", "foot"].map((n) => `${n}_${s}`),
);

/** How far up a body its neck begins. */
const NECK_SHARE = 0.84;

/** A part of a kit, made if need be. */
export function part(kit: Kit, name: string) {
  let g = kit.parts.get(name) ?? null;
  if (!g) {
    g = kit.make[name]?.() ?? null;
    if (g) kit.parts.set(name, g);
  }
  return g;
}

/** The job of making a kit's cloak, given back until it is finished. */
export function cloakJob(kit: Kit) {
  let work: ReturnType<typeof cutCloak> | undefined;
  const job = (): unknown => {
    // Someone may have wanted it at once in the meantime.
    if (!kit.cutting || kit.parts.has("cloak")) return;
    work ??= kit.cutting();
    const cut = work.next();
    if (!cut.done) return [job];
    kit.parts.set("cloak", cut.value);
  };
  return job;
}

/** Milliseconds of getting ready done at a time, if no one job is longer. */
const SLICE = 8;

/**
 * Makes ready what would otherwise be made as the first to wear it comes by,
 * a little at a time; but `first` whatever is wanted soonest. A job may
 * return others, to be done next. Returns how to stop.
 */
export function prepare(all: Kit[], first: (() => unknown)[] = []) {
  const jobs = [
    ...first,
    ...all.flatMap((kit) =>
      Object.keys(kit.make).map((name) => (): unknown => part(kit, name)),
    ),
    // Then all of it as each face has it, from the parts there are by now.
    ...all.map(
      (kit) => (): unknown =>
        kit.faces.flatMap((_, face) =>
          [...kit.parts.keys()]
            .filter((name) => !UNFACED.has(name))
            .map((name) => () => partOf(kit, name, face)),
        ),
    ),
  ];
  // In a busy scene there may be no idle time at all: then a little is taken,
  // and less often once what is wanted soonest is done.
  const rest = jobs.length - first.length;
  const later = (f: () => void): number =>
    window.requestIdleCallback
      ? window.requestIdleCallback(f, {
          timeout: jobs.length > rest ? 30 : 200,
        })
      : window.setTimeout(f, jobs.length > rest ? 16 : 100);
  const never =
    window.cancelIdleCallback?.bind(window) ?? window.clearTimeout.bind(window);
  let next = 0;
  const step = () => {
    const end = performance.now() + SLICE;
    do {
      const more = jobs.shift()?.();
      if (Array.isArray(more)) jobs.unshift(...more);
    } while (jobs.length && performance.now() < end);
    if (jobs.length) next = later(step);
  };
  next = later(step);
  return () => never(next);
}

/** What is the same whatever the face. */
const UNFACED = new Set(["cloak", "veil", "wrap", "straps"]);

/** A part as someone with a certain face has it. */
function partOf(kit: Kit, name: string, face: number): BufferGeometry | null {
  const f = kit.faces[face];
  if (!face || !f) return part(kit, name);
  const key = `${name}:${face}`;
  let g = kit.faced.get(key) ?? null;
  if (g) return g;
  if (name === "limbs") {
    // The same skin as the whole body's, less what is under the clothes.
    const whole = partOf(kit, BODY, face);
    const index = part(kit, name)?.index;
    if (!whole || !index) return whole;
    g = new BufferGeometry();
    for (const [n, a] of Object.entries(whole.attributes)) g.setAttribute(n, a);
    g.setIndex(index);
  } else {
    const bare = part(kit, name);
    if (!bare) return null;
    g = bend(bare, faceWarp(f, kit.marks, kit.head.at, kit.head.scale));
  }
  kit.faced.set(key, g);
  return g;
}

/**
 * Clips for a body of another size than the man they were made for: it keeps
 * its own bone lengths, with his hip movements scaled to its height. In a
 * long skirt (`skirted`, at rest) the steps are shorter and the feet kept low.
 */
function fitted(clips: AnimationClip[], ratio: number, skirted?: Object3D) {
  return clips.map((clip) => {
    const c = clip.clone();
    c.tracks = c.tracks.filter(
      (t) => t.name.endsWith(".quaternion") || t.name === "pelvis.position",
    );
    for (const t of c.tracks) {
      if (t.name !== "pelvis.position") continue;
      for (let i = 0; i < t.values.length; i++) t.values[i] *= ratio;
    }
    if (skirted && /^(Walk|Jog_Fwd|Sprint)_Loop$/.test(c.name))
      for (const t of c.tracks) {
        const [, name] =
          /^((?:thigh|calf|foot)_[lr])\.quaternion$/.exec(t.name) ?? [];
        const rest = name && skirted.getObjectByName(name)?.quaternion;
        if (!rest) continue;
        const share = name.startsWith("thigh")
          ? 0.12
          : c.name === "Walk_Loop"
            ? 0.42
            : 0.55;
        const q = new Quaternion();
        for (let i = 0; i < t.values.length; i += 4)
          q.fromArray(t.values, i).slerp(rest, share).toArray(t.values, i);
      }
    return c;
  });
}

/**
 * A kit from a loaded body file, which is left as it is. The woman's file has
 * no clips: she plays the man's (`clips`).
 */
export function kitFor(scene: Object3D, sex: Sex, clips: AnimationClip[]) {
  let kit = kits.get(scene);
  if (kit) return kit;
  const own = clone(scene) as Object3D;
  settle(own);
  const hips = hipHeight(own);
  if (sex === "male") manHips = hips;
  kit = kitOf(
    own,
    sex,
    sex === "male" ? clips : fitted(clips, hips / (manHips ?? hips), own),
    false,
  );
  kits.set(scene, kit);
  return kit;
}

/**
 * Children's, made from the woman's file (child.ts), with the hair of both.
 * Theirs is a boy's kit as far as the tailor goes: a short belted tunic.
 */
export function childKit(woman: Object3D, man: Kit, clips: AnimationClip[]) {
  let kit = childKits.get(woman);
  if (kit) return kit;
  const own = clone(woman) as Object3D;
  settle(own);
  makeChild(own);
  const hips = hipHeight(own);
  const mine = kitOf(
    own,
    "male",
    fitted(clips, hips / (manHips ?? hips)),
    true,
  );
  // The boys': the men's cuts, moved from his skull to theirs.
  const skulls = () => {
    const his = part(man, BODY);
    const theirs = part(mine, BODY);
    return his && theirs
      ? ([skullOf(his, man.head), skullOf(theirs, mine.head)] as const)
      : null;
  };
  let both: ReturnType<typeof skulls> | undefined;
  for (const name of [
    "Hair_SimpleParted",
    "Hair_Buzzed",
    "Hair_Forward",
    "Hair_Shaggy",
  ])
    mine.make[name] = () => {
      const g = part(man, name);
      if (both === undefined) both = skulls();
      return g && both && refit(g, man.head, both[0], mine.head, both[1]);
    };
  kit = mine;
  childKits.set(woman, kit);
  return kit;
}

/** The man's pelvis height at rest, for scaling his clips to the others. */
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
  /** Which of the kit's faces (faces.ts); the first, if unsaid. */
  face?: number;
  /** An eye colour, if not brown. */
  eyes?: Color;
  /** A name from HAIRS. */
  hair: string;
  hairColor: string;
  /** Short, or 2 for a long one. */
  beard: boolean | 2;
  /** Beard showing through the skin, and years, 0..1. */
  stubble?: number;
  age?: number;
  /** No tunic: just the loincloth (a gladiator in training). */
  bare?: boolean;
  /** Over that, a loincloth of this colour, with a broad belt. */
  wrap?: Color;
  /** A padded sleeve on an arm, and shin guards. */
  guards?: Guards;
  /** Strapped up in leather, over the tunic (a charioteer). */
  straps?: boolean;
  /** How the clothes are trimmed, and in what colour: striped in red, if unsaid. */
  trim?: Trim;
  dye?: Color;
  belt?: Color;
  /** A cloak of this colour. */
  cloak?: Color;
  /** The cloak drawn up over the head (a woman's). */
  veil?: boolean;
  /** Sandals, if unsaid. */
  shoes?: Shoes;
};

/**
 * The same clothes for someone lying back: their skirts go with the legs all
 * the way, where on foot they hang from the hips.
 */
export function lying(kit: Kit, g: BufferGeometry) {
  const out = g.clone();
  const { position, skinIndex, skinWeight } = out.attributes;
  const [hip, knee] = kit.legs.at;
  const [thighL, calfL, , thighR, calfR] = kit.legs.bones;
  const pelvis = kit.bones.indexOf("pelvis");
  const ramp = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const leg = ramp(hip.y + 0.06, hip.y - 0.1, y);
    if (leg <= 0) continue;
    const left = ramp(-0.09, 0.09, position.getX(i));
    if (leg < 1) {
      skinIndex.setXYZW(i, pelvis, thighL, thighR, 0);
      skinWeight.setXYZW(i, 1 - leg, leg * left, leg * (1 - left), 0);
      continue;
    }
    const low = ramp(knee.y + 0.08, knee.y - 0.08, y);
    skinIndex.setXYZW(i, thighL, calfL, thighR, calfR);
    skinWeight.setXYZW(
      i,
      left * (1 - low),
      left * low,
      (1 - left) * (1 - low),
      (1 - left) * low,
    );
  }
  return out;
}

/** How far the arms are drawn in, as a share of height (see cloth.ts). */
const slimOf = (kit: Kit) =>
  kit.child ? 0.0015 : kit.sex === "male" ? 0.0085 : 0.003;

const cache = new Map<string, Material>();
function shared<T extends Material>(key: string, make: () => T) {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    cache.set(key, m);
  }
  return m;
}

/** What is put on a body, each a mesh of its own on the body's bones. */
const WORN = [
  "tunic",
  "cloak",
  "veil",
  "hair",
  "beard",
  "wrap",
  "straps",
] as const;

/**
 * A new copy of the kit's body, dressed. Its materials are shared with every
 * other body that looks alike, so don't change them; nor dispose them.
 */
export function dress(kit: Kit, look: Look, shadows = true) {
  const model = clone(kit.scene) as Object3D;
  const body = bodyOf(model);
  for (const m of skinned(model)) {
    m.userData.bare = m.material;
    // Eyes and brows are too small to cast a shadow worth its cost.
    m.castShadow = shadows && m === body;
    m.receiveShadow = true;
    // One skeleton for all of it, so its bones are worked out only once.
    if (body && m !== body) m.bind(body.skeleton, body.bindMatrix);
  }
  for (const name of WORN) {
    if (!body) break;
    const worn = new SkinnedMesh(body.geometry, body.material);
    worn.name = name;
    worn.bind(body.skeleton, body.bindMatrix);
    worn.castShadow = shadows;
    worn.receiveShadow = true;
    body.parent?.add(worn);
  }
  model.userData.body = body;
  model.userData.kit = kit;
  restyle(model, look);
  return model;
}

/** Change how a body from `dress` looks: its skin, face, hair and clothes. */
export function restyle(model: Object3D, look: Look) {
  const body = model.userData.body as SkinnedMesh | null;
  const kit = model.userData.kit as Kit;
  const face = look.face ?? 0;
  const put = (m: Mesh, g: BufferGeometry | null, on = true) => {
    m.visible = on && !!g;
    if (g) m.geometry = g;
    return m.visible;
  };
  const tinted = (bare: MeshStandardMaterial, painted: boolean) =>
    shared(`hair:${bare.uuid}:${look.hairColor}:${painted}`, () => {
      const c = bare.clone();
      c.color.set(look.hairColor);
      c.vertexColors = painted;
      return c;
    });
  const woven = (cloth: Color, legs?: Legs) => {
    const trim = look.trim ?? (kit.sex === "male" ? "stripes" : "plain");
    const dye = look.dye ?? CLAVUS;
    const belt = look.belt ?? BELT;
    return shared(
      `cloth:${legs ? kit.sex : ""}:${cloth.getHexString()}:${trim}:${dye.getHexString()}:${belt.getHexString()}`,
      () => garment(cloth, trim, dye, belt, legs),
    );
  };
  for (const m of skinned(model)) {
    const bare = m.userData.bare as MeshStandardMaterial | undefined;
    if (m === body && bare) {
      put(m, partOf(kit, look.bare ? BODY : "limbs", face));
      const shoes = look.shoes ?? "sandals";
      const wear = {
        stubble: look.stubble ?? 0,
        age: look.age ?? 0,
        flush: kit.child ? 1 : 0,
      };
      m.material = shared(
        `skin:${bare.uuid}:${look.skin}:${shoes}:${kit.child}:${wear.stubble}:${wear.age}:${guardsKey(look)}`,
        () => {
          const tone = new Color(SKIN_TONES[look.skin] ?? SKIN_TONES[1]);
          const tint = new Color(
            tone.r / BASE_TONE.r,
            tone.g / BASE_TONE.g,
            tone.b / BASE_TONE.b,
          );
          return skin(
            bare,
            tint,
            shoes,
            slimOf(kit),
            kit.measure,
            kit.head,
            wear,
            look.guards,
            look.wrap,
          );
        },
      );
    } else if (m.name === "tunic") {
      if (put(m, kit.tunic, !look.bare))
        m.material = woven(
          look.cloth,
          kit.sex === "female" ? kit.legs : undefined,
        );
    } else if (m.name === "wrap" || m.name === "straps") {
      const cloth = m.name === "wrap" ? look.wrap : look.straps && look.cloth;
      if (!cloth) m.visible = false;
      else if (put(m, part(kit, m.name))) m.material = woven(cloth);
    } else if (m.name === "cloak" || m.name === "veil") {
      const { cloak } = look;
      const on = !look.bare && !!cloak && (m.name === "cloak" || !!look.veil);
      if (!on) m.visible = false;
      else if (put(m, part(kit, m.name)))
        m.material = woven(cloak, m.name === "cloak" ? kit.legs : undefined);
    } else if (m.name === "hair" || m.name === "beard") {
      let name = m.name === "hair" ? look.hair : BEARDS[Number(look.beard)];
      if (m.name === "hair") {
        if (look.veil && look.cloak) name = "Hair_Plain";
        else if (name && !part(kit, name)) name = HAIRS[kit.sex][0];
      }
      if (!put(m, name ? partOf(kit, name, face) : null) || !kit.mane) continue;
      m.material = GROWN.has(name)
        ? shared(`locks:${look.hairColor}`, () => locks(look.hairColor))
        : tinted(kit.mane, !!m.geometry.attributes.color);
    } else if (bare) {
      put(m, partOf(kit, m.name, face));
      const { eyes: iris } = look;
      // The brows share the hair's texture.
      if (bare.name.startsWith("MI_Hair")) m.material = tinted(bare, false);
      else
        m.material = iris
          ? shared(`eyes:${bare.uuid}:${iris.getHexString()}`, () =>
              eyes(bare, iris),
            )
          : bare;
    }
  }
}

const guardsKey = ({ guards: g, wrap }: Look) =>
  `${wrap?.getHexString()}:${g && [g.arm, g.left, g.right, g.metal].join()}`;

/** Set whether a dressed body's meshes are culled by the camera's view. */
export function cullable(model: Object3D, on: boolean) {
  model.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) m.frustumCulled = on;
  });
}
