"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  FloatType,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  OctahedronGeometry,
  RedFormat,
  Sphere,
  Vector2,
  Vector3,
} from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loft } from "../circus/horses";
import type { Economy } from "../economy/simulate";
import { getCity, subscribeCity } from "../state/store";
import { GRID_SEGMENTS, groundGrid } from "../world/heightfield";
import {
  type Agent,
  GROUP,
  type Kind,
  onWalkChanged,
  SKIN_TONES,
  setAgents,
} from "./agents";
import { generatePeople } from "./generatePeople";
import {
  agentOut,
  agentPosition,
  FAR,
  FOOT,
  PEOPLE_CLOCK,
  PEOPLE_STATE,
} from "./motion";
import { setPicker } from "./picker";

/* ------------------------------------------------------------- geometry */

/** Parts of a figure, by how the shader colours them. */
const PART = { cloth: 0, skin: 1, load: 2, fixed: 3 } as const;

function part(
  g: BufferGeometry,
  kind: number,
  color: string,
  shadeBase = 1,
  /** How a limb swings as they walk: how far, and the height it turns at. */
  swing: readonly [number, number] = [0, 0],
) {
  const geo = g.index ? g.toNonIndexed() : g;
  const n = geo.attributes.position.count;
  const c = new Color(color);
  const colors = new Float32Array(n * 3);
  const parts = new Float32Array(n).fill(kind);
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const y0 = box?.min.y ?? 0;
  const y1 = box?.max.y ?? 1;
  for (let i = 0; i < n; i++) {
    // Darker towards the bottom of each part: cheap shading on tiny things.
    const t = (geo.attributes.position.getY(i) - y0) / (y1 - y0 || 1);
    const k = shadeBase + (1 - shadeBase) * t;
    colors[i * 3] = c.r * k;
    colors[i * 3 + 1] = c.g * k;
    colors[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute("color", new BufferAttribute(colors, 3));
  geo.setAttribute("aPart", new BufferAttribute(parts, 1));
  const swings = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) swings.set(swing, i * 2);
  geo.setAttribute("aSwing", new BufferAttribute(swings, 2));
  geo.deleteAttribute("uv");
  return geo;
}

const at = (g: BufferGeometry, x: number, y: number, z: number) => {
  g.translate(x, y, z);
  return g;
};

/** A figure about 1.7 m tall, facing +z: tunic, shoulders, head, and a sack. */
function figure(x = 0, z = 0, cloth: string | null = null) {
  const clothPart = cloth ? PART.fixed : PART.cloth;
  const clothColor = cloth ?? "#ffffff";
  return [
    // The tunic's ends are hidden (the ground, the shoulders): no caps.
    part(
      at(new CylinderGeometry(0.17, 0.25, 1.02, 6, 1, true), x, 0.51, z),
      clothPart,
      clothColor,
      0.75,
    ),
    part(
      at(new CylinderGeometry(0.21, 0.17, 0.34, 6, 1, true), x, 1.19, z),
      clothPart,
      clothColor,
      0.9,
    ),
    part(
      at(new CylinderGeometry(0.06, 0.21, 0.13, 6, 1, true), x, 1.425, z),
      clothPart,
      clothColor,
    ),
    part(
      at(new OctahedronGeometry(0.115, 0), x, 1.61, z - 0.03),
      PART.fixed,
      "#2b1e15",
    ),
    part(at(new OctahedronGeometry(0.12, 0), x, 1.57, z), PART.skin, "#ffffff"),
  ];
}

/**
 * The same figure for those near enough to make out: a belted tunic, bare
 * arms and legs that swing, and hair.
 */
function fullFigure() {
  const tunic = new LatheGeometry(
    [
      [0.23, 0.5],
      [0.185, 0.82],
      [0.15, 1.03],
      [0.19, 1.28],
      [0.165, 1.4],
      [0.05, 1.47],
    ].map(([x, y]) => new Vector2(x, y)),
    8,
  ).scale(1, 1, 0.74);
  const limb = (
    x: number,
    low: number,
    high: number,
    r: number,
    swing: number,
  ) =>
    part(
      at(
        new CylinderGeometry(r, r * 0.72, high - low, 5, 1, true),
        x,
        (low + high) / 2,
        0,
      ),
      PART.skin,
      "#ffffff",
      1,
      [swing, high],
    );
  return [
    part(tunic, PART.cloth, "#ffffff", 0.72),
    limb(-0.09, 0, 0.7, 0.07, 0.5),
    limb(0.09, 0, 0.7, 0.07, -0.5),
    limb(-0.2, 0.78, 1.38, 0.043, -0.38),
    limb(0.2, 0.78, 1.38, 0.043, 0.38),
    ...[-1, 1].map((s) =>
      part(
        at(
          new CylinderGeometry(0.055, 0.078, 0.27, 6, 1).rotateZ(s * 0.12),
          s * 0.195,
          1.29,
          0,
        ),
        PART.cloth,
        "#ffffff",
        0.85,
        [s * 0.38, 1.38],
      ),
    ),
    part(
      at(new IcosahedronGeometry(0.1, 0).scale(0.9, 1.2, 1), 0, 1.58, 0.01),
      PART.skin,
      "#ffffff",
    ),
    part(
      at(
        new IcosahedronGeometry(0.105, 0).scale(0.95, 1.1, 1),
        0,
        1.63,
        -0.025,
      ),
      PART.fixed,
      "#2b1e15",
    ),
  ];
}

/** Merged and re-indexed, so shared corners are shaded once. */
function merged(parts: BufferGeometry[]) {
  const g = mergeGeometries(parts);
  if (!g) throw new Error("people: could not merge geometry");
  return mergeVertices(g);
}

function personGeometry(full: boolean) {
  const sack = at(new BoxGeometry(0.42, 0.3, 0.34), 0.1, 1.55, -0.05);
  sack.rotateZ(0.2);
  return merged([
    ...(full ? fullFigure() : figure()),
    part(sack, PART.load, "#c9b48a", 0.8),
  ]);
}

/**
 * An ox cart: a wagon on two wheels, with its load, behind a yoke of oxen
 * and the carter who leads them. Near the walker walk/haulage.ts draws it
 * properly; this keeps to the same outline.
 */
function cartGeometry() {
  const wheel = (x: number) => {
    const g = new CylinderGeometry(0.6, 0.6, 0.1, 10);
    g.rotateZ(Math.PI / 2);
    return part(at(g, x, 0.6, -0.4), PART.fixed, "#4a3522");
  };
  const ox = (x: number, coat: string) => [
    part(
      at(
        loft(
          [
            [1.05, -0.9, 0.18, 0.2],
            [1.0, -0.35, 0.31, 0.37],
            [1.02, 0.38, 0.28, 0.4],
            [1.16, 0.95, 0.1, 0.18],
          ],
          1,
          0,
          6,
        ),
        x,
        0,
        2.45,
      ),
      PART.fixed,
      coat,
      0.7,
    ),
    part(
      at(
        loft(
          [
            [1.33, 0.95, 0.1, 0.05, -0.75],
            [1.15, 1.15, 0.11, 0.12, -0.75],
            [0.92, 1.4, 0.05, 0.06, -0.75],
          ],
          1,
          0,
          5,
        ),
        x,
        0,
        2.45,
      ),
      PART.fixed,
      coat,
      0.75,
    ),
    ...[-0.66, 0.44].flatMap((z) =>
      [-0.17, 0.17].map((s) =>
        part(
          at(
            new CylinderGeometry(0.09, 0.05, 0.85, 4, 1, true),
            x + s,
            0.42,
            2.45 + z,
          ),
          PART.fixed,
          coat,
          0.6,
        ),
      ),
    ),
  ];
  return merged([
    part(
      at(new BoxGeometry(1.3, 0.58, 2.75), 0, 1.05, -0.4),
      PART.cloth,
      "#ffffff",
      0.7,
    ),
    part(
      at(new BoxGeometry(1.05, 0.25, 2.4), 0, 1.42, -0.4),
      PART.fixed,
      "#a9805c",
      0.8,
    ),
    wheel(-0.77),
    wheel(0.77),
    part(
      at(new BoxGeometry(0.09, 0.09, 2.4), 0, 0.98, 2),
      PART.fixed,
      "#46321f",
    ),
    part(
      at(new BoxGeometry(1.5, 0.09, 0.1), 0, 1.44, 3.1),
      PART.fixed,
      "#80603f",
    ),
    ...ox(-0.4, "#a89f92"),
    ...ox(0.4, "#b5a88f"),
    ...figure(-0.42, 4.35, "#d8ccb0"),
  ]);
}

/** A litter: a curtained cabin on two poles, on the shoulders of four men. */
function litterGeometry() {
  const bearers = [
    [-0.47, 1.62],
    [0.47, 1.62],
    [-0.47, -1.62],
    [0.47, -1.62],
  ].flatMap(([x, z]) => figure(x, z, "#b39a5e"));
  const pole = (x: number) =>
    part(
      at(new BoxGeometry(0.07, 0.07, 4.6), x, 1.5, 0),
      PART.fixed,
      "#6d4b2c",
    );
  const roof = new CylinderGeometry(0.3, 0.86, 0.2, 4, 1)
    .rotateY(Math.PI / 4)
    .scale(1, 1, 1.75);
  return merged([
    part(
      at(new BoxGeometry(1.06, 1.05, 2.02), 0, 1.5, 0),
      PART.cloth,
      "#ffffff",
      0.75,
    ),
    part(at(roof, 0, 2.13, 0), PART.fixed, "#54301f", 0.8),
    pole(-0.62),
    pole(0.62),
    ...bearers,
  ]);
}

/* --------------------------------------------------------------- shader */

const skinGlsl = SKIN_TONES.map((h) => {
  const c = new Color(h);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
}).join(", ");

const STEP = (9000 / GRID_SEGMENTS).toFixed(6);

const COMMON = /* glsl */ `
attribute vec4 aSeg;
attribute vec4 aMove;
attribute vec4 aWin;
attribute vec4 aLook;
attribute vec2 aExtra;
attribute float aPart;
attribute vec2 aSwing;
uniform float uTime;
uniform float uHour;
uniform float uShares[10];
uniform float uDensity;
uniform float uBob;
uniform sampler2D uGround;
uniform vec3 uNear;
uniform vec3 uMid;
const vec3 PEOPLE_SKIN[6] = vec3[6](${skinGlsl});

// The terrain grid, interpolated as its triangles are (see heightfield.ts).
float peopleGround(vec2 p) {
  vec2 g = (p + 4500.0) / ${STEP};
  if (g.x < 0.0 || g.y < 0.0 || g.x >= ${GRID_SEGMENTS}.0 || g.y >= ${GRID_SEGMENTS}.0) return 11.0;
  ivec2 i = ivec2(floor(g));
  vec2 f = g - vec2(i);
  float a = texelFetch(uGround, i, 0).r;
  float b = texelFetch(uGround, i + ivec2(0, 1), 0).r;
  float c = texelFetch(uGround, i + ivec2(1, 1), 0).r;
  float d = texelFetch(uGround, i + ivec2(1, 0), 0).r;
  if (f.x + f.y <= 1.0) return a + (d - a) * f.x + (b - a) * f.y;
  return c + (b - c) * (1.0 - f.x) + (d - c) * (1.0 - f.y);
}
`;

/** Where the agent is and which way it faces: the same sums as motion.ts. */
const MOTION = /* glsl */ `
vec2 pA = aSeg.xy;
vec2 pAB = aSeg.zw - aSeg.xy;
float pLen = length(pAB);
float pSpeed = aMove.x;
vec2 pPos = pA;
vec2 pDir;
float pWalk = 0.0;
if (pLen > 0.01 && pSpeed > 0.0) {
  float t = fract(uTime * pSpeed / (2.0 * pLen) + aMove.y);
  float s = t < 0.5 ? t * 2.0 : 2.0 - t * 2.0;
  pPos = pA + pAB * s;
  pDir = (t < 0.5 ? pAB : -pAB) / pLen;
  pWalk = 1.0;
} else if (pLen > 0.0001) {
  pDir = pAB / pLen;
} else {
  float an = aMove.y * 6.2832;
  pDir = vec2(cos(an), sin(an));
}
vec3 pFwd = vec3(pDir.x, 0.0, pDir.y);
vec3 pRight = vec3(pDir.y, 0.0, -pDir.x);
vec3 pWorld = vec3(pPos.x, max(peopleGround(pPos), aWin.w) + aExtra.x + ${FOOT.toFixed(2)}, pPos.y);

float pVis = smoothstep(aWin.x - 0.25, aWin.x, uHour) * (1.0 - smoothstep(aWin.y, aWin.y + 0.25, uHour));
pVis *= step(aWin.z + 0.00001, uShares[int(aMove.w + 0.5)]);
pVis *= step(aExtra.y, uDensity);
float pDist = distance(cameraPosition, pWorld);
pVis *= 1.0 - smoothstep(${(FAR * 0.75).toFixed(1)}, ${FAR.toFixed(1)}, pDist);
// Near the walker, people are drawn as full figures instead (same sums on the CPU).
pVis *= step(uNear.z, distance(pPos, uNear.xy));
// A little farther, by the mesh of full figures.
pVis *= step(uMid.z, distance((aSeg.xy + aSeg.zw) * 0.5, uMid.xy));
// Far off, figures grow a little, so the streets still read as busy.
float pScale = aMove.z * pVis * clamp(pDist / 450.0, 1.0, 2.4);
`;

const NOBODY_NEAR = new Vector3(0, 0, 0);
/** Where the figures drawn in full are: a centre and a radius (see pickFull). */
const MID = new Vector3(0, 0, 0);

function peopleMaterial(
  ground: DataTexture,
  bob: number,
  people: "none" | "far" | "full" = "none",
) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = PEOPLE_CLOCK;
    shader.uniforms.uHour = {
      get value() {
        return PEOPLE_STATE.hour;
      },
    };
    shader.uniforms.uShares = { value: PEOPLE_STATE.shares };
    shader.uniforms.uDensity = {
      get value() {
        return PEOPLE_STATE.density;
      },
    };
    shader.uniforms.uBob = { value: bob };
    shader.uniforms.uGround = { value: ground };
    shader.uniforms.uNear = {
      value: people === "none" ? PEOPLE_STATE.hauled : PEOPLE_STATE.near,
    };
    shader.uniforms.uMid = { value: people === "far" ? MID : NOBODY_NEAR };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${COMMON}`)
      .replace(
        "#include <beginnormal_vertex>",
        `${MOTION}
        vec3 objectNormal = pRight * normal.x + vec3(0.0, normal.y, 0.0) + pFwd * normal.z;`,
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 pLocal = position;
        if (aPart > 1.5 && aPart < 2.5 && mod(aLook.w, 16.0) < 7.5) pLocal = vec3(0.0);
        float pStride = sin(uTime * pSpeed * 5.2 + aMove.y * 50.0) * pWalk;
        pLocal.z += pStride * aSwing.x * (aSwing.y - pLocal.y);
        // A child's head is large for its body.
        if (aMove.z < 0.8 && aPart < 3.5 && abs(aPart - 2.0) > 0.5 && pLocal.y > 1.45)
          pLocal = vec3(0.0, 1.45, 0.0) + (pLocal - vec3(0.0, 1.45, 0.0)) * 1.32;
        // Women's tunics reach the ankles.
        if (aLook.w > 15.5 && aPart < 0.5 && pLocal.y < 0.9) pLocal.y -= (0.9 - pLocal.y) * 0.95;
        float pBob = uBob * abs(pStride) * 0.05;
        pLocal *= pScale;
        vec3 transformed = pWorld + pRight * pLocal.x + vec3(0.0, pLocal.y + pBob * pScale, 0.0) + pFwd * pLocal.z;`,
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        vColor.rgb = aPart < 0.5 ? aLook.rgb * color.rgb : (aPart < 1.5 ? PEOPLE_SKIN[int(mod(aLook.w, 8.0))] : color.rgb);`,
      );
  };
  material.customProgramCacheKey = () => "roman-people";
  return material;
}

/* ---------------------------------------------------------------- tiles */

/**
 * Small tiles, so that whole tiles beyond the distance where figures fade
 * out are skipped: from the overview, almost all of them.
 */
const TILE = 700;

/** What is kept for each agent, and how many numbers it takes. */
const INSTANCED = [
  ["aSeg", 4],
  ["aMove", 4],
  ["aWin", 4],
  ["aLook", 4],
  ["aExtra", 2],
] as const;

function write(g: InstancedBufferGeometry, a: Agent, i: number) {
  const { aSeg, aMove, aWin, aLook, aExtra } = g.attributes;
  aSeg.setXYZW(i, a.ax, a.az, a.bx, a.bz);
  aMove.setXYZW(i, a.speed, a.phase, a.size, a.group);
  aWin.setXYZW(i, a.start, a.end, a.rank, a.yMin);
  const robed = a.female && a.kind === "person" && a.role !== "child";
  aLook.setXYZW(
    i,
    a.tint[0],
    a.tint[1],
    a.tint[2],
    a.skin + (a.load ? 8 : 0) + (robed ? 16 : 0),
  );
  aExtra.setXY(i, a.lift, a.lod);
}

function buildTile(base: BufferGeometry, list: Agent[], density: number) {
  // Sorted by lod, so a lower budget just draws fewer instances.
  list.sort((a, b) => a.lod - b.lod);
  const n = list.length;
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  for (const [name, attr] of Object.entries(base.attributes))
    g.setAttribute(name, attr);
  for (const [name, size] of INSTANCED)
    g.setAttribute(
      name,
      new InstancedBufferAttribute(new Float32Array(n * size), size),
    );
  let cx = 0;
  let cz = 0;
  for (const a of list) {
    cx += (a.ax + a.bx) / 2 / n;
    cz += (a.az + a.bz) / 2 / n;
  }
  let radius = 0;
  for (let i = 0; i < n; i++) {
    const a = list[i];
    write(g, a, i);
    radius = Math.max(
      radius,
      Math.hypot(a.ax - cx, a.az - cz),
      Math.hypot(a.bx - cx, a.bz - cz),
    );
  }
  g.userData.agents = list;
  g.userData.lods = list.map((a) => a.lod);
  g.instanceCount = countFor(g, density);
  // Hills, the Circus seats and figures grown with distance, all inside.
  g.boundingSphere = new Sphere(new Vector3(cx, 40, cz), radius + 90);
  return g;
}

/** Figures drawn in full stand within this many metres of the camera. */
const FULL = 120;
/** And never more than this many; the circle shrinks to fit a dense crowd. */
const FULL_MOST = 500;
/** They are picked again once the camera has moved this far. */
const REPICK = 12;

/** The agents close enough to be drawn in full, in one mesh of their own. */
function fullTile(base: BufferGeometry) {
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  for (const [name, attr] of Object.entries(base.attributes))
    g.setAttribute(name, attr);
  for (const [name, size] of INSTANCED)
    g.setAttribute(
      name,
      new InstancedBufferAttribute(new Float32Array(FULL_MOST * size), size),
    );
  g.instanceCount = 0;
  return g;
}

/**
 * Fill it with those whose walk is centred nearest. The rest of the crowd is
 * drawn without them, by the same measure, in the shader.
 */
function pickFull(
  g: InstancedBufferGeometry,
  agents: readonly Agent[],
  x: number,
  z: number,
) {
  const near: { a: Agent; d: number }[] = [];
  for (const a of agents) {
    if (a.kind !== "person" || a.lod > PEOPLE_STATE.density) continue;
    const d = Math.hypot((a.ax + a.bx) / 2 - x, (a.az + a.bz) / 2 - z);
    if (d < FULL) near.push({ a, d });
  }
  let radius = FULL;
  if (near.length > FULL_MOST) {
    near.sort((p, q) => p.d - q.d);
    radius = near[FULL_MOST].d;
    near.length = FULL_MOST;
  }
  near.forEach(({ a }, i) => {
    write(g, a, i);
  });
  for (const [name] of INSTANCED) g.attributes[name].needsUpdate = true;
  g.instanceCount = near.length;
  MID.set(x, z, radius);
}

function countFor(g: InstancedBufferGeometry, density: number) {
  const lods = g.userData.lods as number[];
  let n = 0;
  while (n < lods.length && lods[n] <= density) n++;
  return n;
}

const DENSITY = { high: 1, low: 0.6, off: 0.4 } as const;
export type PeopleQuality = keyof typeof DENSITY;

function build() {
  const started = performance.now();
  const agents = generatePeople();
  setAgents(agents);

  const { heights } = groundGrid();
  const n = GRID_SEGMENTS + 1;
  const ground = new DataTexture(heights, n, n, RedFormat, FloatType);
  ground.magFilter = NearestFilter;
  ground.minFilter = NearestFilter;
  ground.needsUpdate = true;

  const bases: Record<Kind, BufferGeometry> = {
    person: personGeometry(false),
    cart: cartGeometry(),
    litter: litterGeometry(),
  };
  const fullBase = personGeometry(true);
  const materials: Record<Kind, MeshStandardMaterial> = {
    person: peopleMaterial(ground, 1, "far"),
    cart: peopleMaterial(ground, 0),
    litter: peopleMaterial(ground, 0.5),
  };

  const byTile = new Map<string, Agent[]>();
  for (const a of agents) {
    const key = `${a.kind}:${Math.floor((a.ax + a.bx) / 2 / TILE)},${Math.floor((a.az + a.bz) / 2 / TILE)}`;
    const list = byTile.get(key);
    if (list) list.push(a);
    else byTile.set(key, [a]);
  }
  const tiles = [...byTile.entries()].map(([key, list]) => {
    const kind = key.split(":")[0] as Kind;
    const geometry = buildTile(bases[kind], list, 1);
    const mesh = new Mesh(geometry, materials[kind]);
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    return { geometry, mesh };
  });
  const full = new Mesh(fullTile(fullBase), peopleMaterial(ground, 1, "full"));
  full.receiveShadow = true;
  full.frustumCulled = false;
  full.raycast = () => {};

  return {
    agents,
    tiles,
    ground,
    bases,
    full,
    fullBase,
    materials,
    ms: Math.round(performance.now() - started),
  };
}

/* --------------------------------------------------------------- shares */

/** How many of each group are out, from the day's economy and calendar. */
function sharesFor(e: Economy) {
  const t = e.today;
  const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const work = t.rest ? 0.35 : 1;
  const s = PEOPLE_STATE.shares;
  s[GROUP.street] = t.rest ? 0.75 : t.games ? 0.85 : 1;
  s[GROUP.porters] = clamp(t.delivered / 260_000, 0.06) * work;
  // Dearer bread, longer queues; any shortfall and everyone is in line.
  s[GROUP.queue] =
    t.shortfall > 0 ? 1 : clamp(0.4 + (e.index.wheat - 0.9) * 0.9, 0.3, 1);
  s[GROUP.forum] = t.rest ? 0.45 : t.festival ? 0.7 : 1;
  s[GROUP.baths] = 1;
  s[GROUP.games] = t.games ? 1 : 0.12;
  s[GROUP.quay] = clamp(t.delivered / 260_000, 0.1) * (t.rest ? 0.5 : 1);
  s[GROUP.road] = 1;
  s[GROUP.carts] = clamp(0.35 + (0.65 * t.sent) / 320_000, 0.3);
  s[GROUP.litters] = t.rest ? 0.6 : 1;
}

/* ------------------------------------------------------------ component */

const pos = new Vector3();
const projected = new Vector3();
/** Pick within this many CSS pixels of a figure. */
const PICK_RADIUS = 14;

export default function People({ quality }: { quality: PeopleQuality }) {
  const built = useMemo(build, []);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const marker = useRef<Mesh>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.info("people", {
        agents: built.agents.length,
        tiles: built.tiles.length,
        ms: built.ms,
      });
    }
    return () => {
      for (const t of built.tiles) t.geometry.dispose();
      built.full.geometry.dispose();
      built.full.material.dispose();
      built.fullBase.dispose();
      MID.set(0, 0, 0);
      for (const g of Object.values(built.bases)) g.dispose();
      for (const m of Object.values(built.materials)) m.dispose();
      built.ground.dispose();
      setAgents([]);
    };
  }, [built]);

  // A walk cut short where it ran into something: drawn so from here on.
  const redo = useRef(0);
  useEffect(() => {
    const where = new Map<Agent, [InstancedBufferGeometry, number]>();
    for (const { geometry } of built.tiles)
      (geometry.userData.agents as Agent[]).forEach((a, i) => {
        where.set(a, [geometry, i]);
      });
    onWalkChanged((index) => {
      const a = built.agents[index];
      const at = where.get(a);
      if (!at) return;
      const [g, i] = at;
      write(g, a, i);
      for (const name of ["aSeg", "aMove", "aExtra"])
        g.attributes[name].needsUpdate = true;
      redo.current ||= PEOPLE_CLOCK.value + 0.5;
    });
    return () => onWalkChanged(null);
  }, [built]);

  // The device's budget: fewer figures on slower machines.
  useEffect(() => {
    PEOPLE_STATE.density = DENSITY[quality];
    for (const t of built.tiles)
      t.geometry.instanceCount = countFor(t.geometry, PEOPLE_STATE.density);
    // Picked afresh on the next frame.
    MID.z = 0;
  }, [built, quality]);

  // The economy and the calendar decide how many are out.
  useEffect(() => {
    let economy = getCity().economy;
    sharesFor(economy);
    return subscribeCity(() => {
      const e = getCity().economy;
      if (e !== economy) {
        economy = e;
        sharesFor(e);
      }
    });
  }, []);

  // Click a figure to meet them. Called by the canvas's missed-click handler
  // and by the monuments' click handler (people stand in front of them).
  useEffect(() => {
    setPicker((clientX, clientY) => {
      const rect = gl.domElement.getBoundingClientRect();
      const time = PEOPLE_CLOCK.value;
      let best = -1;
      let bestD = PICK_RADIUS * PICK_RADIUS;
      for (let i = 0; i < built.agents.length; i++) {
        const a = built.agents[i];
        if (!agentOut(a)) continue;
        agentPosition(a, time, pos);
        if (pos.distanceToSquared(camera.position) > FAR * FAR * 0.56) continue;
        projected.copy(pos);
        projected.y += 0.9 * a.size;
        projected.project(camera);
        if (projected.z > 1 || projected.z < -1) continue;
        const x = rect.left + ((projected.x + 1) / 2) * rect.width;
        const y = rect.top + ((1 - projected.y) / 2) * rect.height;
        const d = (x - clientX) ** 2 + (y - clientY) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return best >= 0 ? best : null;
    });
    return () => setPicker(null);
  }, [built, camera, gl]);

  useFrame((state) => {
    PEOPLE_CLOCK.value = state.clock.elapsedTime;
    const { hour, person } = getCity();
    PEOPLE_STATE.hour = hour;

    // Skip tiles wholly beyond the distance where figures have faded out.
    for (const t of built.tiles) {
      const sphere = t.geometry.boundingSphere;
      if (!sphere) continue;
      t.mesh.visible =
        sphere.center.distanceTo(camera.position) < FAR + sphere.radius;
    }

    const { x, z } = camera.position;
    const stale = redo.current > 0 && PEOPLE_CLOCK.value > redo.current;
    if (stale || MID.z === 0 || Math.hypot(x - MID.x, z - MID.y) > REPICK) {
      redo.current = 0;
      pickFull(built.full.geometry, built.agents, x, z);
    }

    // A marker over the one picked out of the crowd.
    const m = marker.current;
    if (!m) return;
    const a = person === null ? undefined : built.agents[person];
    if (!a || !agentOut(a)) {
      m.visible = false;
      return;
    }
    agentPosition(a, PEOPLE_CLOCK.value, pos);
    const grow = Math.max(1, pos.distanceTo(camera.position) / 120);
    const top = a.kind === "person" ? 1.8 * a.size : 2.4;
    m.visible = true;
    m.position.set(
      pos.x,
      pos.y +
        top +
        0.9 * grow +
        Math.sin(state.clock.elapsedTime * 3) * 0.15 * grow,
      pos.z,
    );
    m.scale.setScalar(grow);
    m.rotation.y += 0.03;
  });

  const markerGeo = useMemo(() => {
    const g = new ConeGeometry(0.45, 1.1, 4);
    g.rotateX(Math.PI);
    return g;
  }, []);
  const markerMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#d9622f",
        depthTest: false,
        transparent: true,
        opacity: 0.95,
      }),
    [],
  );
  useEffect(
    () => () => {
      markerGeo.dispose();
      markerMat.dispose();
    },
    [markerGeo, markerMat],
  );

  return (
    <>
      {built.tiles.map((t) => (
        <primitive key={t.mesh.uuid} object={t.mesh} />
      ))}
      <primitive object={built.full} />
      <mesh
        ref={marker}
        geometry={markerGeo}
        material={markerMat}
        renderOrder={10}
        visible={false}
        raycast={() => {}}
      />
    </>
  );
}
