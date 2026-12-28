"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  type AnimationAction,
  AnimationMixer,
  BoxGeometry,
  Color,
  Frustum,
  Group,
  LoopOnce,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Sphere,
  Vector3,
} from "three";
import { venueIn } from "../arena/venues";
import { BALLOON } from "../balloon/flight";
import {
  brawl,
  FOES,
  type Foe,
  floored,
  LIES_S,
  provoke,
  scare,
  trample,
  tumble,
} from "../crime/brawl";
import { GUARDS } from "../crime/chase";
import { CRIME, jailed, laidLow, note } from "../crime/state";
import { type Agent, allAgents, SKIN_TONES } from "../people/agents";
import { CLOTH, roleOf } from "../people/identity";
import { agentOut, PEOPLE_STATE } from "../people/motion";
import { BOARD, BY_CARTS, CART } from "../ride/cart";
import { flee } from "../ride/flee";
import { HORSE } from "../ride/horse";
import { RIDERS } from "../ride/riders-out";
import { ABROAD, CARTS } from "../ride/steer";
import { groundAt } from "../world/heightfield";
import { bear, recline } from "./bear";
import {
  CITIZEN_FEMALE_URL,
  CITIZEN_URL,
  childKit,
  cloakJob,
  dress,
  HAIR_COLORS,
  type Kit,
  kitFor,
  type Look,
  lying,
  part,
  prepare,
  restyle,
  type Sex,
  WALK_CLIP,
} from "./body";
import {
  type Appearance,
  type Bystanders,
  bystanders,
  carve,
  type Doing,
  numbersOf,
  onHead,
  playing,
} from "./bystanders";
import { carry } from "./carry";
import { bodiesNow, GIRTH, stands, TOUCH, takeKnocks } from "./contact";
import { FACES } from "./faces";
import { type Fighting, fight, PLAYS } from "./fists";
import { HATS } from "./hats";
import {
  BEARERS,
  HAUL_MOST,
  type Haul,
  LEADER,
  type Load,
  makeHaulage,
  PASSENGER,
} from "./haulage";
import { MINDED, makeJostle } from "./jostle";
import { makeMender } from "./mend";
import type { Walk } from "./physics";
import { PLAYER } from "./player";
import { ride } from "./shape";
import { type Mover, makeTraffic, mover, widest } from "./traffic";

/** The bodies there are: a child's is its own, not a small grown one. */
type Build = Sex | "child";
const BUILDS = ["male", "female", "child"] as const;
const buildOf = (a: Agent): Build =>
  roleOf(a.role).status === "child" ? "child" : a.female ? "female" : "male";

/**
 * The crowd near the walker, as full figures. The city's people are drawn
 * as small instanced figures for the view from the sky (people/People.tsx);
 * at street level those within REACH of the walker are left out of that
 * draw, and the same agents, at the same places along the same walks, are
 * drawn here instead: dressed, walking and standing about.
 *
 * Figures are a fixed number of bodies, re-dressed as people come and go. If
 * more people are near than there are bodies, the rest in view are light
 * figures, and past those the city's own: no one goes missing.
 */
const SLOTS: Record<Build, number> = { male: 12, female: 6, child: 3 };
const REACH = 42;
/** They push past the player, and can be squeezed past themselves. */
const CROWD = { soft: true, falls: true };
/** Children are only ever in the way. */
const CHILD = { soft: true, falls: false };
/** How many see the player coming and step aside: on foot, and on a horse.
 * The rest have their minds on something else, until they are bumped into. */
const HEEDS = { foot: 0.4, horse: 0.5 };
/** Run into at least this fast by someone on foot, they may fall. */
const BOWLED = 3.4;
const WORDS = [
  "Watch where you're going!",
  "Mind yourself, friend!",
  "Have you no eyes?",
  "By Hercules, look out!",
];
/** How far they reach, before, behind and to the side (haulage.ts). */
const OX_CART = [3.75, 1, 0.85] as const;
const LITTER = [1.6, 1.6, 0.75] as const;
/** Carts and litters are drawn properly this near; whoever leads or bears
 * them has a full body nearer still, for so many of them, and a light one
 * otherwise. */
const HAULED = 75;
/** And minded by the riders, who are followed further than that. */
const RIDDEN = 135;
const CREW_NEAR = 16;
const CREW = 6;
/** How wide they come about at the end of their way, metres; and the room a
 * loop needs beyond that. */
const LOOPS = { cart: [2.6, 3.4], litter: [1.7, 1.4] } as const;
/** Beyond the full bodies, light figures (bystanders.ts): how far, how many. */
const BEYOND = 100;
const LIGHT: Record<Build, number> = { male: 200, female: 100, child: 50 };
/** Of all kinds together, on a device that draws the whole crowd. */
const LIGHT_MOST = 260;
/** Full bodies dressed in one frame; whoever waits is a light figure till then. */
const DRESSED = 1;
/** Grid cell for finding who is near, metres. */
const CELL = 32;
/** How fast a figure turns to face where it walks, per second. */
const TURN = 7;
/** Only those this near cast shadows, and are animated every frame. */
const CLOSE = 18;

/** The clips a figure blends between, in the order of its weights. */
const CLIPS = [
  "Walk_Loop",
  "Idle_Loop",
  "Idle_Talking_Loop",
  "Sword_Idle",
  "Sword_Attack",
] as const;
const [WALK, IDLE, TALK, GUARD, STRIKE] = [0, 1, 2, 3, 4];

/** The wooden practice sword (rudis), held in the right hand. */
const RUDIS = (() => {
  const g = new BoxGeometry(0.035, 0.05, 0.56).translate(0, 0, 0.22);
  return {
    geometry: g,
    material: new MeshStandardMaterial({ color: "#7a5636", roughness: 0.9 }),
  };
})();

/** The one nearest the player, by their number in the crowd; -1 for no one. */
export const STREET = { i: -1, d: Number.POSITIVE_INFINITY, time: 0 };
/** Where someone in the crowd is now, on the ground plane. */
/** Where the full bodies stand, strayed from their walks as they may have. */
const DRAWN = new Map<number, { x: number; z: number }>();

/** Someone's place on their walk, or beside it if that is where they are. */
function found(i: number, a: Agent) {
  const p = place(a, STREET.time);
  const d = DRAWN.get(i);
  if (d) {
    p.x = d.x;
    p.z = d.z;
  }
  return p;
}

export function personAt(i: number) {
  const f = FOES.get(i);
  if (f) return f.mode === "dead" ? null : { x: f.x, z: f.z };
  const a = allAgents()[i];
  if (!a || !agentOut(a)) return null;
  const p = found(i, a);
  return { x: p.x, z: p.z };
}

/** Whom a player may rob or strike: grown people, not in the arena. */
const fairGame = (a: Agent) =>
  a.role !== "gladiator" && roleOf(a.role).status !== "child";

/** Struck, or robbed and aware of it: they are in it now. */
export function turnOn(i: number) {
  const a = allAgents()[i];
  if (!a || !fairGame(a)) return null;
  return provoke(i, a, found(i, a), PEOPLE_STATE.hour);
}

/** Where they are: on their walk, or wherever a fight has taken them. */
function whereNow(i: number, a: Agent, time: number) {
  const f = FOES.get(i);
  if (!f) return place(a, time);
  at.x = f.x;
  at.z = f.z;
  at.dx = f.dx;
  at.dz = f.dz;
  at.moving = f.speed > 0.3;
  return at;
}

type Slot = {
  /** The body and its bones, for posing by hand. */
  body: Parameters<typeof fight>[0];
  /** Fists up, 0..1; and seconds into a punch. */
  guard: number;
  punch: number;
  how: Fighting;
  blows: number;
  fall: number;
  build: Build;
  model: Object3D;
  mixer: AnimationMixer;
  /** One action per clip in CLIPS. */
  acts: AnimationAction[];
  hats: Object3D[];
  /** The practice sword, shown only for gladiators. */
  sword: Object3D;
  /** Seconds until a gladiator's next stroke, and left of the current one. */
  cool: number;
  /** Stepped aside from their way for the player, metres; to which side; and
   * where they were pushed to, if leant on. */
  ox: number;
  oz: number;
  side: number;
  leanX: number;
  leanZ: number;
  /** Whether they have seen the player coming; asked once each time. */
  met: "" | "foot" | "horse";
  heeds: boolean;
  /** Bumped into: which way they reel and how fast, and how far they tip. */
  kx: number;
  kz: number;
  tip: number;
  prone: boolean;
  swing: number;
  /** The agent shown, or -1. */
  agent: number;
  yaw: number;
  y: number;
  /** Each clip's weight, eased towards the wanted one. */
  w: number[];
  /** Meshes that can cast a shadow. */
  casters: Object3D[];
  /** Animation time not yet played (far figures are updated every other frame). */
  owed: number;
};

/** Who is out, in which cells, by the segment they walk. */
function gridOf(agents: readonly Agent[]) {
  const cells = new Map<number, number[]>();
  agents.forEach((a, i) => {
    if (a.kind !== "person") return;
    const i0 = Math.floor(Math.min(a.ax, a.bx) / CELL);
    const i1 = Math.floor(Math.max(a.ax, a.bx) / CELL);
    const j0 = Math.floor(Math.min(a.az, a.bz) / CELL);
    const j1 = Math.floor(Math.max(a.az, a.bz) / CELL);
    // Long walks (the roads out of town) are few; keep their cells bounded.
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) return;
    for (let ci = i0; ci <= i1; ci++) {
      for (let cj = j0; cj <= j1; cj++) {
        const key = ci * 100_000 + cj;
        const list = cells.get(key);
        if (list) list.push(i);
        else cells.set(key, [i]);
      }
    }
  });
  return cells;
}

/**
 * Where an agent is and which way they face, on the ground plane: the same
 * sums as the people's vertex shader (and motion.ts).
 */
const at = { x: 0, z: 0, dx: 0, dz: 1, moving: false };
function place(a: Agent, time: number) {
  const dx = a.bx - a.ax;
  const dz = a.bz - a.az;
  const len = Math.hypot(dx, dz);
  at.x = a.ax;
  at.z = a.az;
  at.moving = false;
  if (len > 0.01 && a.speed > 0) {
    const t = ((((time * a.speed) / (2 * len) + a.phase) % 1) + 1) % 1;
    const s = t < 0.5 ? t * 2 : 2 - t * 2;
    at.x += dx * s;
    at.z += dz * s;
    const sign = t < 0.5 ? 1 : -1;
    at.dx = (sign * dx) / len;
    at.dz = (sign * dz) / len;
    at.moving = true;
  } else if (len > 0.0001) {
    at.dx = dx / len;
    at.dz = dz / len;
  } else {
    const an = a.phase * Math.PI * 2;
    at.dx = Math.cos(an);
    at.dz = Math.sin(an);
  }
  return at;
}

/** Bumped into: a step or two that way, unless there is a wall. */
function reel(s: Slot, p: typeof at, walk: Walk, dt: number) {
  s.tip = Math.max(0, s.tip - dt * 1.7);
  const v = Math.hypot(s.kx, s.kz);
  if (v < 0.05) return;
  const [ux, uz] = [s.kx / v, s.kz / v];
  const room =
    walk.clearance(
      p.x + s.ox,
      s.y + 0.9,
      p.z + s.oz,
      ux,
      0,
      uz,
      v * dt + 0.35,
    ) - 0.32;
  const by = Math.max(0, Math.min(v * dt, room));
  s.ox += ux * by;
  s.oz += uz * by;
  s.leanX += ux * by;
  s.leanZ += uz * by;
  const k = Math.exp(-dt * 5);
  s.kx *= k;
  s.kz *= k;
}

/**
 * Out of the player's way: to the side as the two come towards each other,
 * further and faster before a horse; and whoever just stands there shifts a
 * little when leant on. They drift back once there is room again.
 */
function giveWay(
  s: Slot,
  key: string,
  p: typeof at,
  walk: Walk,
  dt: number,
  /** Children always look out. */
  wary: boolean,
) {
  const rx = PLAYER.x - p.x;
  const rz = PLAYER.z - p.z;
  const d = Math.hypot(rx, rz);
  const hoofs = HORSE.riding && HORSE.speed > 1;
  let wx = 0;
  let wz = 0;
  let quick = 1.5;
  const how = hoofs ? "horse" : "foot";
  if (d > (hoofs ? 16 : 4.5)) s.met = "";
  else if (s.met !== how) {
    s.met = how;
    s.heeds = wary || Math.random() < HEEDS[how];
  }
  if (d < (hoofs ? 14 : 3.5) && Math.abs(PLAYER.y - s.y) < 2.2) {
    if (!s.heeds) s.side = 0;
    else if (hoofs) {
      const hx = Math.sin(HORSE.yaw);
      const hz = Math.cos(HORSE.yaw);
      const along = -(rx * hx + rz * hz);
      const across = -(rx * hz - rz * hx);
      if (
        along > -1.4 &&
        along < 2.5 + HORSE.speed * 1.1 &&
        Math.abs(across) < 1.25
      ) {
        s.side ||= across < 0 ? -1 : 1;
        const to = s.side * 1.25 - across;
        wx = hz * to;
        wz = -hx * to;
        quick = 3.4;
      } else s.side = 0;
    } else if (p.moving) {
      const ahead = rx * p.dx + rz * p.dz;
      const across = rx * p.dz - rz * p.dx;
      if (ahead > -0.7 && ahead < 2.8 && Math.abs(across) < 0.8) {
        s.side ||= across > 0 ? -1 : 1;
        const to = (across + s.side * 0.8) * Math.min(1, (2.8 - ahead) / 1.4);
        wx = p.dz * to;
        wz = -p.dx * to;
      } else s.side = 0;
    }
    if (TOUCH.key === key && TOUCH.t > 0.3) {
      s.side ||= 1;
      s.leanX += (-TOUCH.nz * s.side + TOUCH.nx * 0.4) * 1.3 * dt;
      s.leanZ += (TOUCH.nx * s.side + TOUCH.nz * 0.4) * 1.3 * dt;
      const far = Math.hypot(s.leanX, s.leanZ);
      if (far > 0.9) {
        s.leanX *= 0.9 / far;
        s.leanZ *= 0.9 / far;
      }
    }
  } else s.side = 0;
  // Back when no one stands where they were.
  if (d > 1.2 && TOUCH.key !== key) {
    s.leanX = 0;
    s.leanZ = 0;
  }
  wx += s.leanX;
  wz += s.leanZ;
  const far = Math.hypot(wx, wz);
  if (far > 0.05) {
    // Not into a wall: round the other side, if there is one there.
    const room = walk.clearance(
      p.x,
      s.y + 0.9,
      p.z,
      wx / far,
      0,
      wz / far,
      far + 0.3,
    );
    if (room < far + 0.28) {
      s.side = -s.side;
      const k = Math.max(0, room - 0.3) / far;
      wx *= k;
      wz *= k;
      s.leanX *= k;
      s.leanZ *= k;
    }
  } else quick = 0.7;
  const gx = wx - s.ox;
  const gz = wz - s.oz;
  const go = Math.hypot(gx, gz);
  if (go < 1e-4) return;
  const k = Math.min(1, (quick * dt) / go);
  const nx = s.ox + gx * k;
  const nz = s.oz + gz * k;
  // Never a step into the player.
  const was = Math.hypot(rx - s.ox, rz - s.oz);
  const now = Math.hypot(rx - nx, rz - nz);
  if (now < GIRTH * 2 + 0.03 && now < was) return;
  s.ox = nx;
  s.oz = nz;
}

/** Which clips an agent should be showing, as weights in CLIPS order. */
const WANT = CLIPS.map(() => 0);
function wanted(a: Agent, moving: boolean, striking: boolean, foe?: Foe) {
  WANT.fill(0);
  if (striking) WANT[STRIKE] = 1;
  else if (moving) WANT[WALK] = 1;
  else if (a.role === "gladiator") WANT[GUARD] = 1;
  else if (foe?.mode === "fight") WANT[IDLE] = 1;
  else if (pick(a.seed, 5) < 0.45) WANT[TALK] = 1;
  else WANT[IDLE] = 1;
  return WANT;
}

/** Who has a full body already. */
const held = new Map<number, Slot>();
const view = new Frustum();
const dyed = new Color();
const seen = new Matrix4();
/** Room for one person and a step more, to see if they are in view. */
const person = new Sphere(new Vector3(), 2.2);
/** How fast the walk plays for someone's pace and height. */
const strideOf = (speed: number, tall: number, build: Build) =>
  Math.min(
    build === "child" ? 2.4 : 1.9,
    // A woman's steps are shorter (see body.ts), so quicker.
    Math.max(0.5, speed / (WALK_CLIP * tall * (build === "female" ? 0.88 : 1))),
  );

/** A small, steady hash of an agent's seed, 0..1, for picking looks. */
function pick(seed: number, salt: number) {
  const x = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Dyes for stripes and roundels; on dark cloth they are pale instead. */
const DYES = ["#6d2436", "#7a2f24", "#2c3c60", "#3b2f24", "#6e4a1c"].map(
  (c) => new Color(c),
);
const PALE = new Color("#cdb584");
const BELTS = ["#4a3426", "#2e211a", "#6b4526"].map((c) => new Color(c));
const CLOAKS = (
  ["brown", "dark", "grey", "ochre", "madder", "woad", "green"] as const
).map((c) => new Color(CLOTH[c]));
/** A woman's wrap is brighter. */
const WRAPS = (
  ["undyed", "rose", "ochre", "madder", "woad", "green", "white"] as const
).map((c) => new Color(CLOTH[c]));
const SOLDIER_CLOAK = new Color("#6a2119");
const PURPLE = new Color("#571f3f");

/** Clothes to go with who they are: the poor plain, the better off trimmed. */
function dressOf(a: Agent, sex: Sex): Partial<Look> {
  const one = <T,>(from: readonly T[], salt: number) =>
    from[Math.floor(pick(a.seed, salt) * from.length)];
  const { status } = roleOf(a.role);
  const [r, g, b] = a.tint;
  const dark = r * 0.3 + g * 0.59 + b * 0.11 < 0.13;
  const dye = dark ? PALE : one(DYES, 11);
  const belt = one(BELTS, 12);
  const wears = pick(a.seed, 13);
  if (status === "slave" || status === "child")
    return { trim: "plain", belt, shoes: wears < 0.5 ? "none" : "sandals" };
  if (status === "soldier")
    return {
      trim: "roundels",
      dye: PALE,
      belt,
      cloak: SOLDIER_CLOAK,
      shoes: "boots",
    };
  if (status === "senator")
    return {
      trim: "stripes",
      dye: PURPLE,
      belt,
      cloak: WRAPS[6],
      shoes: "boots",
    };
  const t = pick(a.seed, 14);
  return {
    trim:
      t < 0.2 ? "plain" : t < 0.5 ? "stripes" : t < 0.75 ? "roundels" : "bands",
    dye,
    belt,
    cloak:
      wears < (sex === "female" ? 0.6 : 0.34) && !a.load
        ? one(sex === "female" ? WRAPS : CLOAKS, 15)
        : undefined,
    shoes: pick(a.seed, 16) < 0.4 ? "boots" : "sandals",
  };
}

/** Which hat someone wears, or -1. */
function hatOf(a: Agent, sex: Sex) {
  if (sex === "female" || a.role === "gladiator") return -1;
  const { status } = roleOf(a.role);
  if (status === "senator" || status === "soldier") return -1;
  const h = pick(a.seed, 17);
  return h < 0.12 ? 0 : h < 0.2 ? 1 : -1;
}

/** One of a list of [what, how common], for 0..1. */
function among<T>(list: readonly (readonly [T, number])[], at: number) {
  let left = at * list.reduce((a, [, w]) => a + w, 0);
  for (const [what, w] of list) {
    left -= w;
    if (left < 0) return what;
  }
  return list[0][0];
}
const MENS = [
  ["Hair_Forward", 32],
  ["Hair_Curls", 20],
  ["Hair_Buzzed", 18],
  ["Hair_Receding", 12],
  ["Hair_Shaggy", 10],
  ["Hair_SimpleParted", 8],
] as const;
const OLD_MENS = [
  ["Hair_Receding", 50],
  ["Hair_Forward", 20],
  ["Hair_Shaggy", 15],
  ["Hair_Curls", 15],
] as const;
const WOMENS = [
  ["Hair_Knot", 32],
  ["Hair_Plait", 25],
  ["Hair_Waves", 25],
  ["Hair_Curls", 10],
  ["Hair_Long", 8],
] as const;
const BOYS = [
  ["Hair_Forward", 35],
  ["Hair_Buzzed", 25],
  ["Hair_Curls", 25],
  ["Hair_Shaggy", 15],
] as const;
const GIRLS = [
  ["Hair_Long", 30],
  ["Hair_Buns", 25],
  ["Hair_Waves", 20],
  ["Hair_Knot", 15],
  ["Hair_Plait", 10],
] as const;
/** Hazel, green and grey, among the fair; most eyes are brown. */
const EYES = ["#7d6a35", "#5f7a58", "#6f8794"].map((c) => new Color(c));

function lookOf(a: Agent, build: Build): Look {
  const sex: Sex = a.female ? "female" : "male";
  const child = build === "child";
  const grey = !child && pick(a.seed, 3) < 0.16;
  const { status } = roleOf(a.role);
  const cut = pick(a.seed, 1);
  const beard =
    child || sex === "female" || status === "soldier"
      ? false
      : pick(a.seed, 4) < (grey ? 0.5 : 0.24);
  const shave = pick(a.seed, 21);
  const clothes = dressOf(a, sex);
  return {
    cloth: new Color().setRGB(a.tint[0], a.tint[1], a.tint[2]),
    skin: a.skin,
    face: Math.floor(pick(a.seed, 19) * FACES[build].length),
    eyes:
      a.skin <= 2 && pick(a.seed, 20) < 0.3
        ? EYES[Math.floor(pick(a.seed, 22) * EYES.length)]
        : undefined,
    // Under a hat, or a helmet all day, hair cropped short.
    hair:
      !child && (hatOf(a, sex) >= 0 || status === "soldier")
        ? sex === "male"
          ? "Hair_Buzzed"
          : "Hair_Plain"
        : among<string>(
            child
              ? sex === "male"
                ? BOYS
                : GIRLS
              : sex === "female"
                ? WOMENS
                : grey
                  ? OLD_MENS
                  : MENS,
            cut,
          ),
    hairColor: grey
      ? HAIR_COLORS[HAIR_COLORS.length - 1]
      : HAIR_COLORS[Math.floor(pick(a.seed, 2) * (HAIR_COLORS.length - 1))],
    beard: beard && pick(a.seed, 23) < (grey ? 0.55 : 0.2) ? 2 : beard,
    stubble:
      child || sex === "female"
        ? 0
        : shave < 0.35
          ? 0
          : shave < 0.75
            ? 0.4
            : 0.8,
    age: child ? 0 : grey ? 1 : pick(a.seed, 24) < 0.35 ? 0.5 : 0,
    ...clothes,
    ...(a.role === "gladiator" && {
      bare: true,
      wrap: LOINCLOTHS[Math.floor(pick(a.seed, 26) * LOINCLOTHS.length)],
      cloth: LOINCLOTHS[Math.floor(pick(a.seed, 26) * LOINCLOTHS.length)],
      cloak: undefined,
      trim: "plain" as const,
      // A padded sleeve on the sword arm, and on most a shin guard too.
      guards: { arm: "r" as const, left: pick(a.seed, 27) < 0.6 ? 0.25 : 0 },
    }),
    veil: sex === "female" && !!clothes.cloak && pick(a.seed, 25) < 0.6,
  };
}

/** Undyed and faded linen, for those in training. */
const LOINCLOTHS = ["#b5a583", "#96805c", "#8a4030", "#a48f6a", "#5d6858"].map(
  (c) => new Color(c),
);

/** The hair all the light figures of a build have. */
const LIGHT_HAIR: Record<Build, string> = {
  male: "Hair_Forward",
  female: "Hair_Knot",
  child: "Hair_Forward",
};

/** What to carve the light figures of a build from, everything they may wear. */
function lightOf(kit: Kit, build: Build) {
  return bystanders(
    kit,
    LIGHT[build],
    carve(kit, [
      { part: "skin", g: part(kit, "limbs") },
      { part: "cloth", g: kit.tunic },
      { part: "hair", g: part(kit, LIGHT_HAIR[build]) },
      { part: "cloak", g: build === "child" ? null : part(kit, "cloak") },
      { part: "veil", g: build === "female" ? part(kit, "veil") : null },
      ...(build === "male"
        ? [
            {
              part: "cap" as const,
              g: onHead(HATS[0].geometry, kit, HATS[0].up),
            },
            {
              part: "straw" as const,
              g: onHead(HATS[1].geometry, kit, HATS[1].up),
            },
          ]
        : []),
    ]),
  );
}

/** Those in training, on guard and striking: how many moments of each. */
const DRILL = [
  ["Sword_Idle", 8],
  ["Sword_Attack", 12],
] as const;
/** And the light figures of them, in loincloth and belt, sword in hand. */
function drillLight(kit: Kit) {
  const hand = kit.scene.getObjectByName("hand_r");
  kit.scene.updateMatrixWorld(true);
  const sword = RUDIS.geometry.clone();
  if (hand) sword.applyMatrix4(hand.matrixWorld);
  return bystanders(
    kit,
    20,
    carve(
      kit,
      [
        { part: "skin", g: part(kit, "body") },
        { part: "cloth", g: part(kit, "wrap") },
        { part: "hair", g: part(kit, LIGHT_HAIR.male) },
        { part: "straw", g: ride(sword, kit.bones.indexOf("hand_r")) },
      ],
      DRILL.map(([clip, frames]) => ({ clip, frames })),
      0.8,
    ),
    playing(
      DRILL.map(([, n]) => n),
      [0, DRILL[0][1]],
    ),
  );
}

/** The same look as `lookOf`, as numbers for a light figure. */
const appearanceOf = (a: Agent, build: Build, look = lookOf(a, build)) =>
  numbersOf(
    look,
    a.role === "gladiator"
      ? // Of the two, the straw's colour is that of his wooden sword.
        1
      : build === "male"
        ? hatOf(a, build)
        : -1,
  );

function makeSlot(kit: Kit, build: Build): Slot {
  const look: Look = {
    cloth: new Color(1, 1, 1),
    skin: 1,
    hair: "",
    hairColor: HAIR_COLORS[0],
    beard: false,
  };
  const body = dress(kit, look);
  const model = new Group();
  model.rotation.order = "YXZ";
  model.add(body);
  model.visible = false;
  const casters: Object3D[] = [];
  const bone: Record<string, Object3D> = {};
  body.traverse((o) => {
    bone[o.name] ??= o;
    if (o.castShadow) casters.push(o);
  });
  const mixer = new AnimationMixer(body);
  const acts = CLIPS.map((name) => {
    const c = kit.clips.find((k) => k.name === name);
    if (!c) throw new Error(`citizen has no ${name}`);
    return mixer.clipAction(c);
  });
  acts[STRIKE].setLoop(LoopOnce, 1);
  acts[STRIKE].clampWhenFinished = true;
  const sword = new Mesh(RUDIS.geometry, RUDIS.material);
  sword.castShadow = true;
  sword.visible = false;
  body.getObjectByName("hand_r")?.add(sword);
  const hats =
    build !== "male"
      ? []
      : HATS.map((h) => {
          const hat = new Mesh(h.geometry, h.material);
          hat.visible = false;
          hat.castShadow = true;
          carry(body, "Head", hat, new Vector3(0, h.up, 0.012));
          casters.push(hat);
          return hat;
        });
  return {
    body: { model: body, bone },
    guard: 0,
    punch: PUNCH,
    how: {
      guard: 0,
      block: 0,
      wind: 0,
      move: "quick",
      t: 9,
      run: 0,
      armed: false,
      still: 0,
    },
    blows: 0,
    fall: 0,
    build,
    model,
    mixer,
    acts,
    hats,
    sword,
    cool: 0,
    ox: 0,
    oz: 0,
    side: 0,
    leanX: 0,
    leanZ: 0,
    met: "",
    heeds: true,
    kx: 0,
    kz: 0,
    tip: 0,
    prone: false,
    swing: 0,
    agent: -1,
    yaw: 0,
    y: 0,
    w: CLIPS.map(() => 0),
    casters,
    owed: 0,
  };
}

/** What a cart carries: stone by day, and by the evening whatever is let in. */
function loadFor(a: Agent): Load {
  if (a.end < 9) return "sacks";
  if (a.start < 12) return "stone";
  return (["wine", "wine", "timber", "bricks"] as const)[
    Math.floor(pick(a.seed, 31) * 4)
  ];
}

/** Livery of the houses that keep a litter, by its curtains or undyed. */
const LIVERY = (["undyed", "ochre", "madder", "brown", "grey"] as const).map(
  (c) => new Color(CLOTH[c]),
);
/** Who leads a cart, or bears a litter: the k-th of them. */
function crewman(a: Agent, k: number): { as: Agent; look: Look } {
  const seed = a.seed + k * 7.31;
  const cart = a.kind === "cart";
  const c = cart
    ? LIVERY[[0, 3, 4][Math.floor(pick(a.seed, 33) * 3)]]
    : LIVERY[Math.floor(pick(a.seed, 34) * LIVERY.length)];
  const as: Agent = {
    ...a,
    kind: "person",
    role: cart ? "carter" : "porter",
    seed,
    size: 1,
    female: false,
    load: false,
    skin: Math.floor(pick(seed, 32) * SKIN_TONES.length),
    tint: [c.r, c.g, c.b],
  };
  const look = lookOf(as, "male");
  look.cloak = undefined;
  if (!cart) {
    look.trim = "bands";
    look.dye = DYES[Math.floor(pick(a.seed, 35) * DYES.length)];
    look.shoes = "sandals";
  }
  return { as, look };
}

const ROBES = (["white", "rose", "woad", "madder", "green"] as const).map(
  (c) => new Color(CLOTH[c]),
);
/** Who is carried in a litter. */
function passenger(a: Agent): { as: Agent; look: Look } {
  const c = ROBES[Math.floor(pick(a.seed, 37) * (a.female ? 5 : 1))];
  const as: Agent = {
    ...a,
    kind: "person",
    size: 1,
    load: false,
    tint: [c.r, c.g, c.b],
  };
  // Their cloak is put off indoors, and this is as good as indoors.
  return {
    as,
    look: { ...lookOf(as, buildOf(as)), cloak: undefined, veil: false },
  };
}

/** A cart or a litter in sight, and how it stands from frame to frame. */
type Hauled = Haul & {
  way: Mover;
  /** Strides taken by those who bear it. */
  steps: number;
  /** The room at each end has been looked at. */
  ends: [boolean, boolean];
  i: number;
  a: Agent;
  d: number;
  /** Near enough for its people to have full bodies. */
  full: boolean;
  /** Seen in this frame. */
  frame: number;
  crew: {
    as: Agent;
    look: Look;
    light: Appearance;
    x: number;
    z: number;
    up: number;
    build: Sex;
    side: "l" | "r" | "back";
    /** A full body, if they are near enough for one. */
    slot: Slot | null;
    /** Put off it by the player, and running: where to. */
    off: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      steps: number;
      gone: boolean;
    } | null;
  }[];
  /** The player's to drive (ride/cart.ts). */
  taken: boolean;
};
function hauledOf(i: number, a: Agent, time: number): Hauled {
  const cart = a.kind === "cart";
  const spots: (readonly [number, number])[] = cart
    ? [LEADER]
    : [...BEARERS, [0, PASSENGER.z]];
  const [fore, aft, r] = cart ? OX_CART : LITTER;
  const { ax, az, bx, bz, speed, phase } = a;
  return {
    way: mover(
      { ax, az, bx, bz, speed, phase, fore, aft, r },
      LOOPS[cart ? "cart" : "litter"][0],
      time,
    ),
    steps: a.seed,
    ends: [false, false],
    i,
    a,
    d: 0,
    full: false,
    frame: 0,
    x: 0,
    y: Number.NaN,
    z: 0,
    yaw: 0,
    pitch: 0,
    bank: 0,
    gone: pick(a.seed, 36) * 9,
    go: 0,
    seed: a.seed,
    crew: spots.map(([x, z], k) => {
      const carried = k === BEARERS.length;
      const { as, look } = carried ? passenger(a) : crewman(a, k);
      const build = as.female ? "female" : "male";
      return {
        as,
        look,
        light: appearanceOf(as, build, look),
        x,
        z,
        up: carried ? PASSENGER.up : 0,
        build,
        side: carried ? "back" : cart || x < 0 ? "r" : "l",
        slot: null,
        off: null,
      };
    }),
    taken: false,
  };
}

/**
 * How far it may bear aside where it is, and how wide it may turn at the end
 * it is making for: as far as the walls allow.
 */
function roomFor(h: Hauled, walk: Walk) {
  const { way: m, a } = h;
  const { ax, az, bx, bz, r } = m.way;
  const clear = (x: number, z: number, dx: number, dz: number, far: number) =>
    walk.clearance(
      x,
      Math.max(groundAt(x, z), a.yMin) + a.lift + 1.3,
      z,
      dx,
      0,
      dz,
      far,
    );
  // From its line, at its middle and its nose.
  const x = m.x + m.dz * m.side;
  const z = m.z - m.dx * m.side;
  const side = (s: number) =>
    Math.max(
      0,
      Math.min(
        2.4,
        ...[0, m.way.fore].map(
          (q) =>
            clear(x + m.dx * q, z + m.dz * q, -m.dz * s, m.dx * s, 4) - r - 0.3,
        ),
      ),
    );
  if (!m.turning) {
    m.right = side(1);
    m.left = side(-1);
  }
  const [wide, more] = LOOPS[a.kind === "cart" ? "cart" : "litter"];
  const long = Math.hypot(bx - ax, bz - az) || 1;
  for (const [k, ex, ez, s] of [
    [0, bx, bz, 1],
    [1, ax, az, -1],
  ] as const) {
    // Not while it is in it, or about to be.
    if (h.ends[k] || m.turning) continue;
    if (Math.hypot(m.x - ex, m.z - ez) < wide * 4 + 2) continue;
    if (Math.hypot(PLAYER.x - ex, PLAYER.z - ez) > 45) continue;
    h.ends[k] = true;
    const dx = (s * (bx - ax)) / long;
    const dz = (s * (bz - az)) / long;
    const cx = ex - dx * wide * 2;
    const cz = ez - dz * wide * 2;
    const free = Math.min(
      clear(cx, cz, -dz, dx, wide + more),
      clear(cx, cz, dz, -dx, wide + more),
    );
    m.loops[k] = widest(m.way, Math.max(0.9, Math.min(wide, free - more)));
  }
}

/** Seconds a passer-by takes over a punch. */
const PUNCH = 0.6;

type Near = { i: number; d: number };

export default function Townspeople({ walk }: { walk: Walk }) {
  const man = useGLTF(CITIZEN_URL);
  const woman = useGLTF(CITIZEN_FEMALE_URL);

  const crowd = useMemo(() => {
    // The man's kit first: the woman's clips are scaled from his.
    const male = kitFor(man.scene, "male", man.animations);
    const kits = {
      male,
      child: childKit(woman.scene, male, man.animations),
      female: kitFor(woman.scene, "female", man.animations),
    };
    // All of one height, before each is given their own.
    const size = {
      male: 1,
      female: kits.male.stature / kits.female.stature,
      child: kits.male.stature / kits.child.stature,
    };
    const slots: Slot[] = [];
    for (const build of BUILDS) {
      for (let k = 0; k < SLOTS[build]; k++)
        slots.push(makeSlot(kits[build], build));
    }
    const root = new Group();
    root.name = "townspeople";
    for (const s of slots) root.add(s.model);
    const light: Partial<Record<Build | "drill", Bystanders>> = {};
    const lengths = [WALK, IDLE, TALK, GUARD, STRIKE].map(
      (k) => male.clips.find((c) => c.name === CLIPS[k])?.duration ?? 1,
    );
    const haulage = makeHaulage();
    root.add(haulage.root);
    /** Bodies for those who lead and bear, made when first wanted. */
    const crew: Slot[] = [];
    return {
      kits,
      size,
      slots,
      root,
      light,
      lengths,
      jostle: makeJostle(),
      mender: makeMender(),
      haulage,
      traffic: makeTraffic(),
      /** The clothes of those who lie back, cut when first wanted. */
      laid: {} as Partial<Record<Sex, Kit["tunic"]>>,
      crew,
    };
  }, [man, woman]);

  const state = useMemo(
    () => ({
      agents: null as readonly Agent[] | null,
      grid: new Map<number, number[]>(),
      stamp: new Int32Array(0),
      frame: 0,
      near: [] as Near[],
      chosen: new Set<number>(),
      looks: new Map<number, Appearance>(),
      carts: [] as Agent[],
      hauled: new Map<number, Hauled>(),
      hauls: [] as Hauled[],
      /** Until someone may complain again, seconds. */
      quiet: 0,
    }),
    [],
  );

  // Clips start here and stop on cleanup, which development's strict mode
  // runs between two mounts; and the crowd's own figures come back.
  useEffect(() => {
    for (const s of crowd.slots) {
      for (const a of s.acts) {
        a.enabled = true;
        a.setEffectiveWeight(0);
        a.play();
      }
    }
    // For tests and debugging in development.
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __townspeople: unknown }).__townspeople = {
        ...crowd,
        restyle,
      };
    }
    const stop = prepare(
      Object.values(crowd.kits),
      BUILDS.flatMap((build) => [
        // The slowest of what they wear first, each on its own.
        () => part(crowd.kits[build], LIGHT_HAIR[build]),
        cloakJob(crowd.kits[build]),
        () => {
          const l = lightOf(crowd.kits[build], build);
          return [
            ...l.steps,
            () => {
              crowd.light[build] = l;
              crowd.root.add(l.mesh);
            },
          ];
        },
      ]).concat(() => {
        const l = drillLight(crowd.kits.male);
        return [
          ...l.steps,
          () => {
            crowd.light.drill = l;
            crowd.root.add(l.mesh);
          },
        ];
      }),
    );
    return () => {
      stop();
      for (const build of [...BUILDS, "drill"] as const) {
        const l = crowd.light[build];
        l?.mesh.removeFromParent();
        l?.dispose();
        delete crowd.light[build];
      }
      for (const s of crowd.slots) {
        s.mixer.stopAllAction();
        s.agent = -1;
        s.model.visible = false;
      }
      PEOPLE_STATE.near.z = 0;
      PEOPLE_STATE.hauled.z = 0;
      CARTS.length = 0;
      state.hauled.clear();
      for (const s of crowd.crew) {
        s.agent = -1;
        s.model.visible = false;
      }
      DRAWN.clear();
    };
  }, [crowd, state]);

  useFrame((three, delta) => {
    const dt = Math.min(delta, 0.1);
    const time = three.clock.elapsedTime;
    const agents = allAgents();
    if (agents.length === 0 || !PLAYER.placed) return;
    if (agents !== state.agents) {
      state.agents = agents;
      state.grid = gridOf(agents);
      state.stamp = new Int32Array(agents.length);
      state.looks.clear();
      crowd.jostle.clear();
      crowd.mender.clear();
      state.carts = agents.filter((a) => a.kind !== "person");
      state.hauled.clear();
      CART.i = -1;
      crowd.traffic.clear();
      for (const s of crowd.crew) s.agent = -1;
    }

    // Everyone out within reach, nearest first.
    const px = PLAYER.x;
    const pz = PLAYER.z;
    const stamp = state.frame + 1;
    // No one's walk runs into a wall.
    crowd.mender.step(agents, walk, px, pz, time, (i) => {
      const k = state.carts.indexOf(agents[i]);
      const h = state.hauled.get(k);
      if (!h) return;
      for (const c of h.crew) if (c.slot) c.slot.agent = -1;
      state.hauled.delete(k);
    });
    // Whoever the player, or their horse, ran into since the last frame.
    state.quiet -= dt;
    const { hour } = PEOPLE_STATE;
    for (const k of takeKnocks("crowd")) {
      const i = Number(k.who.slice(5));
      const a = agents[i];
      const s = crowd.slots.find((q) => q.agent === i);
      if (!a || !s) continue;
      // Not while there is a hand in their purse.
      const at = CRIME.task?.mark;
      if (at?.kind === "stranger" && at.id === i && !k.down) continue;
      const here = () => found(i, a);
      s.heeds = true;
      if (k.down) {
        trample(i, a, here(), hour, k);
        // Those who saw it run for it.
        let runs = 0;
        for (const q of crowd.slots) {
          const b = agents[q.agent];
          if (q === s || !b || !fairGame(b) || runs > 2) continue;
          const at = found(q.agent, b);
          if (Math.hypot(at.x - px, at.z - pz) > 8 || Math.random() < 0.4)
            continue;
          runs++;
          scare(q.agent, b, at, hour);
        }
        continue;
      }
      if (FOES.has(i)) continue;
      if (
        k.speed > BOWLED &&
        !HORSE.riding &&
        fairGame(a) &&
        Math.random() < 0.5
      )
        tumble(i, a, here(), hour, k);
      else {
        const hard = Math.min(3.4, 0.8 + k.speed * 0.6);
        s.kx = k.nx * hard;
        s.kz = k.nz * hard;
        s.tip = Math.min(1, 0.35 + k.speed * 0.16);
      }
      if (state.quiet <= 0 && k.speed > 1.2 && fairGame(a)) {
        state.quiet = 9;
        note(WORDS[Math.floor(Math.random() * WORDS.length)], 2000);
      }
    }
    // And under a balloon coming down, or dragging along.
    const fast = Math.hypot(BALLOON.vx, BALLOON.vy, BALLOON.vz);
    if (BALLOON.on && BALLOON.height < 2.2 && fast > 0.6)
      for (const s of crowd.slots) {
        const a = agents[s.agent];
        if (!a || FOES.has(s.agent) || Math.abs(s.y - BALLOON.y) > 2.2)
          continue;
        const at = found(s.agent, a);
        const nx = at.x - BALLOON.x;
        const nz = at.z - BALLOON.z;
        const d = Math.hypot(nx, nz);
        if (d > 1.3) continue;
        tumble(s.agent, a, at, hour, {
          nx: d > 0.01 ? nx / d : 1,
          nz: d > 0.01 ? nz / d : 0,
          speed: 4,
        });
      }
    // Carts and litters: how each stands, and where people must make way.
    const ways: Parameters<typeof crowd.jostle.cart>[0][] = [];
    const { hauls } = state;
    hauls.length = 0;
    CARTS.length = 0;
    BY_CARTS.length = 0;
    // Left behind, and out of sight: back to its own line.
    if (CART.i >= 0 && Math.hypot(CART.x - px, CART.z - pz) > HAULED)
      CART.i = -1;
    const mine = state.hauled.get(CART.i);
    if (mine) mine.taken = true;
    for (const [i, h] of state.hauled) {
      if (!h.taken || i === CART.i) continue;
      for (const c of h.crew) if (c.slot) c.slot.agent = -1;
      state.hauled.delete(i);
    }
    const reach = RIDERS.out ? RIDDEN : HAULED;
    state.carts.forEach((a, i) => {
      if (mine && i === CART.i) {
        // Where the player has it, whatever the hour and wherever its line.
        mine.d = Math.hypot(CART.x - px, CART.z - pz);
        mine.frame = stamp;
        hauls.push(mine);
        return;
      }
      if (
        px < Math.min(a.ax, a.bx) - reach ||
        px > Math.max(a.ax, a.bx) + reach ||
        pz < Math.min(a.az, a.bz) - reach ||
        pz > Math.max(a.az, a.bz) + reach ||
        !agentOut(a)
      )
        return;
      const p = place(a, time);
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d > HAULED) {
        // Far off they keep to their line, and turn about at the end of it.
        if (d > reach) return;
        const [fore, aft, r] = a.kind === "cart" ? OX_CART : LITTER;
        const to = p.dx * (a.bx - a.ax) + p.dz * (a.bz - a.az) > 0;
        const left = Math.hypot(
          (to ? a.bx : a.ax) - p.x,
          (to ? a.bz : a.az) - p.z,
        );
        CARTS.push({
          x: p.x,
          z: p.z,
          yaw: Math.atan2(p.dx, p.dz),
          pace: a.speed,
          turn: 0,
          about: left / Math.max(a.speed, 0.1),
          fore,
          aft,
          r,
        });
        return;
      }
      let h = state.hauled.get(i);
      if (!h) {
        h = hauledOf(i, a, time);
        state.hauled.set(i, h);
      }
      // Its own line, for now.
      h.x = p.x;
      h.z = p.z;
      h.d = d;
      h.frame = stamp;
      hauls.push(h);
      if (d < 45 && (stamp + i) % 12 === 0) roomFor(h, walk);
    });
    // They make way for one another, and come about where there is room.
    const led = hauls.filter((h) => !h.taken);
    crowd.traffic.step(
      led.map((h) => h.way),
      led.map((h) => h.i),
      time,
      dt,
      [...ABROAD.values()].filter((g) => g.waited),
    );
    for (const h of hauls) {
      const { a, way } = h;
      const was = h.yaw;
      // Back on its line at the edge of sight, where the city's crowd has it.
      if (h.taken) {
        Object.assign(way, { x: CART.x, z: CART.z, yaw: CART.yaw });
        way.pace = CART.speed;
      }
      const k = h.taken ? 1 : Math.min(1, (HAULED - h.d) / 12);
      h.x += (way.x - h.x) * k;
      h.z += (way.z - h.z) * k;
      h.yaw = way.yaw;
      h.go = Math.min(1, Math.abs(way.pace) / a.speed);
      h.gone += way.pace * dt;
      h.steps +=
        (dt * h.go * strideOf(a.speed, crowd.size.male, "male")) /
        crowd.lengths[WALK];
      const { fore, aft, r } = way.way;
      const bend =
        Math.atan2(Math.sin(h.yaw - was), Math.cos(h.yaw - was)) /
        Math.max(dt, 0.005);
      CARTS.push({
        x: h.x,
        z: h.z,
        yaw: h.yaw,
        pace: way.pace,
        turn: Math.max(-0.6, Math.min(0.6, bend)),
        fore,
        aft,
        r,
      });
      const d = Math.hypot(h.x - px, h.z - pz);
      if (d < MINDED + 6)
        ways.push({
          x: h.x,
          z: h.z,
          dx: Math.sin(h.yaw),
          dz: Math.cos(h.yaw),
          pace: way.pace,
          fore,
          aft,
          r,
        });
      if (d > 9) continue;
      const y = Math.max(groundAt(h.x, h.z), a.yMin) + a.lift;
      stands(`cart${h.i}`, h.x, y, h.z, { r, fore, aft, yaw: h.yaw });
      if (a.kind === "cart")
        BY_CARTS.push({
          i: h.i,
          x: h.x,
          y: Number.isNaN(h.y) ? y : h.y,
          z: h.z,
          yaw: h.yaw,
        });
    }
    for (const [i, h] of state.hauled) {
      if (h.frame === stamp) continue;
      for (const c of h.crew) if (c.slot) c.slot.agent = -1;
      state.hauled.delete(i);
    }
    const near = state.near;
    near.length = 0;
    const frame = ++state.frame;
    const { light } = crowd;
    const ready = !!light.male && !!light.female && !!light.child;
    const far = ready ? BEYOND : REACH;
    const i0 = Math.floor((px - far) / CELL);
    const i1 = Math.floor((px + far) / CELL);
    const j0 = Math.floor((pz - far) / CELL);
    const j1 = Math.floor((pz + far) / CELL);
    for (let ci = i0; ci <= i1; ci++) {
      for (let cj = j0; cj <= j1; cj++) {
        const list = state.grid.get(ci * 100_000 + cj);
        if (!list) continue;
        for (const i of list) {
          if (state.stamp[i] === frame) continue;
          state.stamp[i] = frame;
          const a = agents[i];
          // In a fight, or dead of one: counted below.
          if (!agentOut(a) || FOES.has(i)) continue;
          const p = place(a, time);
          const d = Math.hypot(p.x - px, p.z - pz);
          if (d < far) near.push({ i, d });
        }
      }
    }
    brawl(
      walk,
      dt,
      (i) => (agents[i] && agentOut(agents[i]) ? place(agents[i], time) : null),
      CRIME.hiding ||
        CRIME.beaten > 0 ||
        laidLow() ||
        jailed() ||
        !!venueIn(px, pz),
    );
    for (const [i, f] of FOES) {
      if (!agents[i] || (f.mode === "dead" && f.t > LIES_S)) continue;
      near.push({ i, d: Math.hypot(f.x - px, f.z - pz) });
    }
    near.sort((p, q) => p.d - q.d);
    // They make way for one another, and for horses and the watch.
    const { jostle } = crowd;
    held.clear();
    for (const s of crowd.slots) if (s.agent >= 0) held.set(s.agent, s);
    jostle.begin();
    for (const c of ways) jostle.cart(c);
    for (const n of near) {
      if (n.d > MINDED) break;
      const a = agents[n.i];
      const foe = FOES.get(n.i);
      if (foe?.mode === "dead") continue;
      const p = whereNow(n.i, a, time);
      // Aside for the player already: that is where the others find them.
      const aside = held.get(n.i);
      if (aside) {
        p.x += aside.ox;
        p.z += aside.oz;
      }
      // Those on the seats of the Circus stay on them.
      jostle.add(
        n.i,
        p,
        Math.max(groundAt(p.x, p.z), a.yMin) + a.lift,
        p.moving ? a.speed : 0,
        n.d,
        !!foe || a.lift > 1,
      );
    }
    for (const [key, b] of bodiesNow()) {
      if (key.startsWith("crowd") || key.startsWith("cart")) continue;
      for (const off of b.fore ? [-0.6, 0, 0.7] : [0])
        jostle.obstacle(
          b.x + Math.sin(b.yaw) * off,
          b.z + Math.cos(b.yaw) * off,
          b.r + 0.05,
        );
    }
    jostle.step(dt, (x, y, z, ux, uz, far) =>
      walk.clearance(x, y + 1, z, ux, 0, uz, far),
    );
    // Children are left alone, and gladiators carry no purse.
    STREET.i = -1;
    STREET.d = Number.POSITIVE_INFINITY;
    for (const n of near) {
      // No one strays further than this from their walk.
      if (n.d > STREET.d + 2 || n.d > 6) break;
      if (!fairGame(agents[n.i]) || FOES.get(n.i)?.mode === "dead") continue;
      const p = FOES.get(n.i) ?? DRAWN.get(n.i);
      const d = p ? Math.hypot(p.x - px, p.z - pz) : n.d;
      if (d >= STREET.d) continue;
      STREET.i = n.i;
      STREET.d = d;
    }
    STREET.time = time;

    // As many as there are bodies for; the radius stops short of the first
    // left over, so the instanced crowd still draws them.
    // Each watchman and rider out takes the place of one: no more to draw in a chase.
    let watch = RIDERS.out;
    for (const g of GUARDS) if (g.on) watch++;
    // So does each who leads a cart or bears a litter close by.
    hauls.sort((p, q) => p.d - q.d);
    let bodies = CREW;
    for (const h of hauls) {
      const full =
        ready &&
        h.d < CREW_NEAR + (h.crew[0].slot ? 2 : 0) &&
        h.crew.length <= bodies;
      if (full) bodies -= h.crew.length;
      else
        for (const c of h.crew) {
          if (c.slot) c.slot.agent = -1;
          c.slot = null;
        }
      h.full = full;
    }
    watch += CREW - bodies;
    const room = {
      male: Math.max(3, SLOTS.male - watch),
      female: SLOTS.female,
      child: SLOTS.child,
    };
    let radius = far;
    const chosen = state.chosen;
    chosen.clear();
    // Then as many light figures, of whom those out of view are left out.
    let left = ready ? Math.round(LIGHT_MOST * PEOPLE_STATE.density) : 0;
    const spare = { ...LIGHT };
    let full = true;
    let fresh = 0;
    for (const l of Object.values(light)) l.begin();
    const { camera } = three;
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(
      seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    // Carts and litters, and those with them, before the rest of the crowd.
    const { haulage } = crowd;
    haulage.begin();
    const count = { cart: 0, litter: 0, person: 0 };
    let hauled = ready ? HAULED : 0;
    for (const h of hauls) {
      if (!ready) break;
      if (++count[h.a.kind] > HAUL_MOST) {
        hauled = h.d;
        break;
      }
      // Both ends on the ground: the paving, a bridge, a hill.
      const dx = Math.sin(h.yaw);
      const dz = Math.cos(h.yaw);
      const [tail, nose] = h.a.kind === "cart" ? [-0.6, 3] : [-1.7, 1.7];
      const on = (along: number, left = 0) => {
        const x = h.x + dx * along + dz * left;
        const z = h.z + dz * along - dx * left;
        // One that is driven may be on a bridge, or under one.
        const guess = h.taken
          ? CART.y
          : Math.max(groundAt(x, z), h.a.yMin) + h.a.lift;
        return h.d < 40 ? (walk.floor(x, guess, z) ?? guess) : guess;
      };
      const low = on(tail);
      const high = on(nose);
      const pitch = Math.atan2(high - low, nose - tail);
      const y = low - (tail * (high - low)) / (nose - tail);
      const snap = Number.isNaN(h.y) || Math.abs(y - h.y) > 1.5;
      const ease = snap ? 1 : Math.min(1, dt * 8);
      h.y = snap ? y : h.y + (y - h.y) * ease;
      h.pitch += (pitch - h.pitch) * ease;
      // Both wheels too; a litter is carried level.
      if (h.a.kind === "cart" && h.d < 40) {
        const bank = Math.atan2(on(-0.4, 0.77) - on(-0.4, -0.77), 1.54);
        h.bank += (Math.max(-0.3, Math.min(0.3, bank)) - h.bank) * ease;
      }
      if (h.taken) CART.seat = h.y + Math.tan(h.pitch) * BOARD;
      // All its bearers in step.
      const step = h.steps;
      person.center.set(h.x, h.y + 1, h.z);
      person.radius = 5.5;
      const inView = view.intersectsSphere(person);
      person.radius = 2.2;
      // Kept a little way out of view, for the shadows they throw.
      if (inView || h.d < 20) {
        if (h.a.kind === "cart") haulage.cart(h, loadFor(h.a), !h.taken);
        else {
          dyed.setRGB(...h.a.tint);
          haulage.litter(h, dyed, step);
        }
      }
      for (const c of h.crew) {
        // Whoever lies in it tips with it; the rest walk upright.
        const lies = c.side === "back";
        const along = lies
          ? c.z * Math.cos(h.pitch) - c.up * Math.sin(h.pitch)
          : c.z;
        let x = h.x + dz * c.x + dx * along;
        let z = h.z - dx * c.x + dz * along;
        let y = h.y + Math.tan(h.pitch) * c.z + Math.tan(h.bank) * c.x + c.up;
        let { yaw, go } = h;
        let paces = step;
        if (h.taken) {
          c.off ??= { x, y, z, yaw, speed: 0, steps: step, gone: false };
          const o = c.off;
          if (!o.gone) {
            flee(o, walk, dt);
            o.steps +=
              (dt * strideOf(o.speed, crowd.size.male, "male")) /
              crowd.lengths[WALK];
            o.gone = Math.hypot(o.x - px, o.z - pz) > 48;
          }
          if (o.gone) {
            if (c.slot) c.slot.agent = -1;
            c.slot = null;
            continue;
          }
          ({ x, y, z, yaw } = o);
          go = Math.min(1, o.speed / 1.2);
          paces = o.steps;
        }
        const doing: Doing = lies ? 5 : c.side === "l" ? 3 : 4;
        const size = crowd.size[c.build];
        if (h.full && !c.slot) {
          let s = crowd.crew.find((q) => q.agent < 0 && q.build === c.build);
          // One made or dressed in a frame.
          if (++fresh <= DRESSED) {
            if (!s) {
              s = makeSlot(crowd.kits[c.build], c.build);
              s.body.model.rotation.order = "YXZ";
              crowd.crew.push(s);
              crowd.root.add(s.model);
              s.acts[WALK].play();
              s.acts[IDLE].play();
            }
            restyle(s.model.children[0], c.look);
            if (lies) {
              const kit = crowd.kits[c.build];
              crowd.laid[c.build] ??= kit.tunic ? lying(kit, kit.tunic) : null;
              const tunic = s.body.model.getObjectByName("tunic") as Mesh;
              const g = crowd.laid[c.build];
              if (tunic && g) tunic.geometry = g;
            }
            const hat = h.a.kind === "cart" ? hatOf(c.as, "male") : -1;
            s.hats.forEach((o, k) => {
              o.visible = k === hat;
            });
            s.agent = h.i;
            s.model.scale.setScalar(size);
            c.slot = s;
          }
        }
        if (!c.slot) {
          if (inView)
            light[c.build]?.add(
              x,
              y,
              z,
              yaw,
              lies ? time * 0.25 : paces,
              doing,
              size,
              size,
              c.light,
            );
          continue;
        }
        const s = c.slot;
        s.model.position.set(x, y, z);
        s.model.rotation.set(lies ? -h.pitch : 0, yaw, 0);
        // Standing, while they wait for another to go by.
        const walks = lies ? 0 : go;
        s.acts[WALK].setEffectiveWeight(walks);
        s.acts[IDLE].setEffectiveWeight(1 - walks);
        s.acts[IDLE].time = (time + h.seed) % s.acts[IDLE].getClip().duration;
        s.acts[WALK].time = (((paces % 1) + 1) % 1) * crowd.lengths[WALK];
        s.mixer.update(0);
        if (c.side === "back") recline(s.body);
        else if (!c.off) bear(s.body, c.side);
      }
    }
    haulage.end();
    PEOPLE_STATE.hauled.set(px, pz, hauled);
    for (const s of crowd.crew) s.model.visible = s.agent >= 0;

    for (const n of near) {
      const a = agents[n.i];
      const build = buildOf(a);
      if (full && (room[build] === 0 || n.d > REACH)) full = false;
      if (full) {
        room[build]--;
        const wait =
          ready && !held.has(n.i) && !FOES.has(n.i) && ++fresh > DRESSED;
        if (!wait) {
          chosen.add(n.i);
          continue;
        }
      }
      if (left === 0 || spare[build] === 0) {
        radius = n.d;
        break;
      }
      const p = whereNow(n.i, a, time);
      jostle.stray(n.i, p);
      const y = Math.max(groundAt(p.x, p.z), a.yMin) + a.lift;
      person.center.set(p.x, y + 0.9, p.z);
      if (!view.intersectsSphere(person)) continue;
      left--;
      spare[build]--;
      let looks = state.looks.get(n.i);
      if (!looks) {
        if (state.looks.size > 2000) state.looks.clear();
        looks = appearanceOf(a, build);
        state.looks.set(n.i, looks);
      }
      const tall = a.size * crowd.size[build];
      const broad = tall * (0.92 + pick(a.seed, 18) * 0.15);
      if (a.role === "gladiator" && light.drill) {
        // On guard, and every few seconds a stroke.
        const every = 3.4 + pick(a.seed, 7) * 1.6;
        const since = (time + pick(a.seed, 6) * every) % every;
        const strikes = since < crowd.lengths[STRIKE];
        light.drill.add(
          p.x,
          y,
          p.z,
          Math.atan2(p.dx, p.dz),
          strikes
            ? since / crowd.lengths[STRIKE]
            : time / crowd.lengths[GUARD] + pick(a.seed, 6),
          strikes ? 1 : 0,
          broad,
          tall,
          looks,
        );
        continue;
      }
      const doing: Doing = p.moving ? 0 : pick(a.seed, 5) < 0.45 ? 2 : 1;
      const clip = crowd.lengths[doing];
      const pace = p.moving ? strideOf(a.speed, tall, build) : 1;
      light[build]?.add(
        p.x,
        y,
        p.z,
        Math.atan2(p.dx, p.dz),
        (time * pace) / clip + pick(a.seed, 6),
        doing,
        broad,
        tall,
        looks,
      );
    }
    for (const l of Object.values(light)) l.end();
    PEOPLE_STATE.near.set(px, pz, radius);

    // Keep the bodies already showing someone still chosen; free the rest.
    for (const s of crowd.slots) {
      if (s.agent >= 0 && chosen.has(s.agent)) chosen.delete(s.agent);
      else s.agent = -1;
    }
    // Dress a free body for each newcomer.
    for (const i of chosen) {
      const a = agents[i];
      const build = buildOf(a);
      const s = crowd.slots.find((q) => q.build === build && q.agent < 0);
      if (!s) continue;
      s.agent = i;
      s.ox = 0;
      s.oz = 0;
      s.side = 0;
      s.leanX = 0;
      s.leanZ = 0;
      s.met = "";
      s.kx = 0;
      s.kz = 0;
      s.tip = 0;
      restyle(s.model.children[0], lookOf(a, build));
      const p = whereNow(i, a, time);
      jostle.stray(i, p);
      s.fall = 0;
      s.guard = 0;
      s.punch = PUNCH;
      s.blows = FOES.get(i)?.blows ?? 0;
      s.yaw = Math.atan2(p.dx, p.dz);
      s.y = Number.NaN;
      s.w = wanted(a, p.moving, false).slice();
      s.sword.visible = a.role === "gladiator";
      const hat = build === "male" ? hatOf(a, build) : -1;
      s.hats.forEach((h, k) => {
        h.visible = k === hat;
      });
      s.swing = 0;
      s.cool = pick(a.seed, 7) * 3;
      // Not all in step.
      for (const act of s.acts)
        act.time = pick(a.seed, 6) * act.getClip().duration;
      // Some stout, some spare.
      const tall = a.size * crowd.size[build];
      const broad = tall * (0.92 + pick(a.seed, 18) * 0.15);
      s.model.scale.set(broad, tall, broad);
    }

    DRAWN.clear();
    for (const s of crowd.slots) {
      s.model.visible = s.agent >= 0;
      if (s.agent < 0) continue;
      const a = agents[s.agent];
      const foe = FOES.get(s.agent);
      const p = whereNow(s.agent, a, time);
      jostle.stray(s.agent, p);
      const key = `crowd${s.agent}`;
      if (foe) {
        // In a fight they go where they like, from where they stood.
        s.ox = 0;
        s.oz = 0;
        s.tip = 0;
      } else {
        reel(s, p, walk, dt);
        giveWay(s, key, p, walk, dt, !fairGame(a));
      }
      p.x += s.ox;
      p.z += s.oz;

      // Stand on whatever is there: paving, steps, a bridge.
      const guess = Math.max(groundAt(p.x, p.z), a.yMin) + a.lift;
      const floor = walk.floor(p.x, guess, p.z);
      const y = floor ?? guess;
      s.y =
        Number.isNaN(s.y) || Math.abs(y - s.y) > 1
          ? y
          : s.y + (y - s.y) * Math.min(1, dt * 12);
      s.model.position.set(p.x, s.y, p.z);
      DRAWN.set(s.agent, { x: p.x, z: p.z });
      const lies = !!foe && floored(foe);
      if (!lies && Math.hypot(p.x - px, p.z - pz) < 8)
        stands(key, p.x, s.y, p.z, fairGame(a) ? CROWD : CHILD);

      // Turn to face the way they go, quickly at the end of a walk.
      const want =
        s.tip > 0 && !p.moving
          ? Math.atan2(px - p.x, pz - p.z)
          : Math.atan2(p.dx, p.dz);
      let turn = want - s.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      s.yaw += turn * Math.min(1, dt * TURN);
      s.model.rotation.y = s.yaw;
      // Knocked down, or killed: on their back, or on their face.
      if (lies) s.prone = foe.prone;
      s.fall = lies
        ? Math.min(
            1,
            s.fall + dt * (foe.mode === "down" || foe.h > 0 ? 4 : 2.2),
          )
        : Math.max(0, s.fall - dt * 1.6);
      s.model.rotation.x = ((s.prone ? 1 : -1) * s.fall ** 2 * Math.PI) / 2;
      s.model.rotation.z = 0;
      s.model.position.y += 0.13 * s.fall + (foe?.h ?? 0);
      if (s.tip > 0) {
        // Off balance, the way they were pushed.
        const v = Math.hypot(s.kx, s.kz) || 1;
        const sin = Math.sin(s.yaw);
        const cos = Math.cos(s.yaw);
        const by = Math.sin(s.tip * Math.PI) * 0.3;
        s.model.rotation.x += ((s.kx * sin + s.kz * cos) / v) * by;
        s.model.rotation.z = (-(s.kx * cos - s.kz * sin) / v) * by;
      }
      if (foe && foe.blows !== s.blows) {
        s.blows = foe.blows;
        s.punch = 0;
      } else s.punch += dt;
      const fights = foe?.mode === "fight";
      const { how } = s;
      const toward = (was: number, now: number) =>
        was + (now - was) * Math.min(1, dt * 14);
      s.guard += (Number(fights) - s.guard) * Math.min(1, dt * 8);
      how.guard = s.guard;
      how.block = toward(how.block, Number(fights && foe.guard > 0));
      how.wind = toward(how.wind, fights ? foe.wind : 0);
      how.still = toward(how.still, Number(fights && foe.speed < 0.5));
      if (foe) {
        how.move = foe.move;
        how.run = foe.blows;
        // Sent reeling: bent, and swaying.
        if (foe.reels > 0 && !lies) {
          s.model.rotation.x += 0.2 * Math.min(1, foe.reels * 3);
          s.model.rotation.z = 0.12 * Math.sin(foe.reels * 11);
        }
      }

      // Gladiators drill: on guard, then a stroke now and then.
      if (a.role === "gladiator" && !p.moving) {
        s.swing -= dt;
        s.cool -= dt;
        if (s.swing <= 0 && s.cool <= 0) {
          const strike = s.acts[STRIKE];
          strike.reset();
          strike.play();
          s.swing = strike.getClip().duration;
          s.cool = s.swing + 1.2 + pick(a.seed + time, 8) * 2.5;
        }
      }
      const target = wanted(a, p.moving, s.swing > 0 && !s.fall, foe);
      // Into a stroke fast; everything else eases.
      const k = Math.min(1, dt * (s.swing > 0 ? 14 : 6));
      for (let q = 0; q < s.acts.length; q++) {
        s.w[q] += (target[q] - s.w[q]) * k;
        s.acts[q].setEffectiveWeight(s.w[q]);
      }
      // The walk's stride matched to their pace (scaled with their height).
      s.acts[WALK].timeScale = strideOf(
        foe?.speed ?? a.speed,
        s.model.scale.y,
        s.build,
      );
      const close = Math.hypot(p.x - px, p.z - pz) < CLOSE;
      if (s.casters[0] && s.casters[0].castShadow !== close) {
        for (const c of s.casters) c.castShadow = close;
      }
      s.owed += dt;
      if (close || (frame + s.agent) % 2 === 0) {
        s.mixer.update(s.owed);
        s.owed = 0;
        how.t = lies ? 9 : s.punch / PLAYS[how.move];
        fight(s.body, how);
      }
    }
  });

  return <primitive object={crowd.root} />;
}
