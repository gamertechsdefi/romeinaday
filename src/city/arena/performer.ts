/**
 * Bodies for those who perform: the fighters on the sand and the drivers in
 * the Circus. One figure each, its legs and arms animated apart, with bones
 * that can be pointed by hand after the clips have played.
 */
import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type BufferGeometry,
  Color,
  Group,
  type Material,
  Mesh,
  type Object3D,
  Vector3,
} from "three";
import { cullable, dress, JOG_CLIP, type Kit, WALK_CLIP } from "../walk/body";
import { carry } from "../walk/carry";

export { aim } from "../walk/aim";

export function piece(g: BufferGeometry, m: Material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

export const group = (...parts: Object3D[]) => new Group().add(...parts);

/* ----------------------------------------------------------- the bodies */

const LEGS = /^(pelvis|thigh|calf|foot|ball)/;
/** Half a clip, so the legs can run while the arms keep guard. */
function half(clip: AnimationClip, legs: boolean) {
  const c = clip.clone();
  c.name = `${clip.name}:${legs ? "legs" : "arms"}`;
  c.tracks = c.tracks.filter((t) => LEGS.test(t.name) === legs);
  return c;
}

const NAMES = {
  idle: "Idle_Loop",
  guard: "Sword_Idle",
  walk: "Walk_Loop",
  jog: "Jog_Fwd_Loop",
  strike: "Sword_Attack",
} as const;
export type Move = keyof typeof NAMES;
export const MOVES = Object.keys(NAMES) as Move[];

export type Body = {
  model: Group;
  mixer: AnimationMixer;
  legs: Record<Move, AnimationAction>;
  arms: Record<Move, AnimationAction>;
  /** Eased weights of the same. */
  w: Record<string, number>;
  bone: Record<string, Object3D>;
  weapon: Group;
  helmet: Group;
  shield: Group;
  /** On the left shoulder, riding the upper arm. */
  shoulder: Group;
  /** Who is dressed in it. */
  as: unknown;
};

export function makeBody(kit: Kit): Body {
  const figure = dress(kit, {
    cloth: new Color("#efe8da"),
    skin: 1,
    hair: "Hair_Buzzed",
    hairColor: "#2b1d14",
    beard: false,
  });
  const model = new Group().add(figure);
  const mixer = new AnimationMixer(figure);
  const actions = (legs: boolean) =>
    Object.fromEntries(
      MOVES.map((m) => {
        const clip = kit.clips.find((c) => c.name === NAMES[m]);
        if (!clip) throw new Error(`citizen has no ${NAMES[m]}`);
        const a = mixer.clipAction(half(clip, legs));
        a.play();
        a.setEffectiveWeight(m === "idle" ? 1 : 0);
        return [m, a];
      }),
    ) as Record<Move, AnimationAction>;
  const bone: Record<string, Object3D> = {};
  figure.traverse((o) => {
    bone[o.name] ??= o;
  });
  const hand = new Group();
  bone.hand_r.add(hand);
  const head = new Group();
  carry(figure, "Head", head, new Vector3(0, 0.1, 0.025));
  const shoulder = new Group();
  carry(figure, "upperarm_l", shoulder, new Vector3(-0.005, 0.012, 0));
  const arm = new Group();
  model.add(arm);
  cullable(model, false);
  return {
    model,
    mixer,
    legs: actions(true),
    arms: actions(false),
    w: {},
    bone,
    weapon: hand,
    helmet: head,
    shield: arm,
    shoulder,
    as: null,
  };
}

/** Blend a half's clips towards the wanted ones. */
export function blend(
  b: Body,
  half: "legs" | "arms",
  target: Partial<Record<Move, number>>,
  dt: number,
  speed: number,
) {
  const k = 1 - Math.exp(-dt * 12);
  for (const m of MOVES) {
    const key = half + m;
    const w = (b.w[key] ?? 0) + ((target[m] ?? 0) - (b.w[key] ?? 0)) * k;
    b.w[key] = w;
    b[half][m].setEffectiveWeight(w);
  }
  b[half].walk.timeScale =
    Math.sign(speed || 1) *
    Math.min(1.8, Math.max(0.6, Math.abs(speed) / WALK_CLIP));
  b[half].jog.timeScale = Math.min(1.3, Math.max(0.7, speed / JOG_CLIP));
}

export function gait(speed: number) {
  const s = Math.abs(speed);
  const go = Math.min(1, s / 0.5);
  const jog = speed > 0 ? Math.min(1, Math.max(0, (s - 1.8) / 1.2)) : 0;
  return { walk: go * (1 - jog), jog: go * jog, rest: 1 - go };
}
