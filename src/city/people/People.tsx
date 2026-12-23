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
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  OctahedronGeometry,
  RedFormat,
  Sphere,
  Vector3,
} from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Economy } from "../economy/simulate";
import { getCity, subscribeCity } from "../state/store";
import { GRID_SEGMENTS, groundGrid } from "../world/heightfield";
import { type Agent, GROUP, type Kind, SKIN_TONES, setAgents } from "./agents";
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

function part(g: BufferGeometry, kind: number, color: string, shadeBase = 1) {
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
      at(new CylinderGeometry(0.21, 0.17, 0.44, 6), x, 1.24, z),
      clothPart,
      clothColor,
      0.9,
    ),
    part(at(new OctahedronGeometry(0.12, 0), x, 1.57, z), PART.skin, "#ffffff"),
  ];
}

/** Merged and re-indexed, so shared corners are shaded once. */
function merged(parts: BufferGeometry[]) {
  const g = mergeGeometries(parts);
  if (!g) throw new Error("people: could not merge geometry");
  return mergeVertices(g);
}

function personGeometry() {
  const sack = at(new BoxGeometry(0.42, 0.3, 0.34), 0.1, 1.55, -0.05);
  sack.rotateZ(0.2);
  return merged([...figure(), part(sack, PART.load, "#c9b48a", 0.8)]);
}

/** An ox cart: a wagon on two wheels, loaded with amphorae, the ox ahead. */
function cartGeometry() {
  const wheel = (x: number) => {
    const g = new CylinderGeometry(0.6, 0.6, 0.16, 10);
    g.rotateZ(Math.PI / 2);
    return part(at(g, x, 0.6, -0.4), PART.fixed, "#3e3024");
  };
  return merged([
    part(
      at(new BoxGeometry(1.5, 0.55, 2.8), 0, 1.0, -0.4),
      PART.cloth,
      "#ffffff",
      0.7,
    ),
    part(
      at(new BoxGeometry(1.2, 0.45, 2.3), 0, 1.45, -0.4),
      PART.fixed,
      "#b9825c",
      0.8,
    ),
    wheel(-0.85),
    wheel(0.85),
    part(
      at(new BoxGeometry(0.1, 0.1, 1.6), 0, 0.9, 1.6),
      PART.fixed,
      "#5a4632",
    ),
    part(
      at(new BoxGeometry(0.7, 0.75, 1.7), 0, 1.0, 2.9),
      PART.fixed,
      "#6e5c4a",
      0.8,
    ),
    part(
      at(new BoxGeometry(0.55, 0.62, 1.4), 0, 0.31, 2.9),
      PART.fixed,
      "#4e4034",
      0.8,
    ),
    part(
      at(new BoxGeometry(0.38, 0.4, 0.55), 0, 1.15, 3.95),
      PART.fixed,
      "#5e4e3e",
    ),
    ...figure(-1.1, 2.2),
  ]);
}

/** A litter: a curtained cabin on two poles, carried by four slaves. */
function litterGeometry() {
  const bearers = [
    [-0.62, 1.75],
    [0.62, 1.75],
    [-0.62, -1.75],
    [0.62, -1.75],
  ].flatMap(([x, z]) => figure(x, z, "#8a7b66"));
  return merged([
    part(
      at(new BoxGeometry(0.95, 0.95, 1.9), 0, 1.35, 0),
      PART.cloth,
      "#ffffff",
      0.75,
    ),
    part(
      at(new BoxGeometry(1.1, 0.12, 2.1), 0, 1.88, 0),
      PART.fixed,
      "#4a3a2c",
    ),
    part(
      at(new BoxGeometry(0.08, 0.08, 4.3), -0.62, 1.32, 0),
      PART.fixed,
      "#5a4632",
    ),
    part(
      at(new BoxGeometry(0.08, 0.08, 4.3), 0.62, 1.32, 0),
      PART.fixed,
      "#5a4632",
    ),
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
uniform float uTime;
uniform float uHour;
uniform float uShares[10];
uniform float uDensity;
uniform float uBob;
uniform sampler2D uGround;
uniform vec3 uNear;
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
// Far off, figures grow a little, so the streets still read as busy.
float pScale = aMove.z * pVis * clamp(pDist / 450.0, 1.0, 2.4);
`;

const NOBODY_NEAR = new Vector3(0, 0, 0);

function peopleMaterial(ground: DataTexture, bob: number, people = false) {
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
    shader.uniforms.uNear = { value: people ? PEOPLE_STATE.near : NOBODY_NEAR };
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
        if (aPart > 1.5 && aPart < 2.5 && aLook.w < 7.5) pLocal = vec3(0.0);
        float pBob = uBob * pWalk * abs(sin(uTime * pSpeed * 5.2 + aMove.y * 50.0)) * 0.05;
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

function buildTile(base: BufferGeometry, list: Agent[], density: number) {
  // Sorted by lod, so a lower budget just draws fewer instances.
  list.sort((a, b) => a.lod - b.lod);
  const n = list.length;
  const seg = new Float32Array(n * 4);
  const move = new Float32Array(n * 4);
  const win = new Float32Array(n * 4);
  const look = new Float32Array(n * 4);
  const extra = new Float32Array(n * 2);
  let cx = 0;
  let cz = 0;
  for (const a of list) {
    cx += (a.ax + a.bx) / 2 / n;
    cz += (a.az + a.bz) / 2 / n;
  }
  let radius = 0;
  for (let i = 0; i < n; i++) {
    const a = list[i];
    seg.set([a.ax, a.az, a.bx, a.bz], i * 4);
    move.set([a.speed, a.phase, a.size, a.group], i * 4);
    win.set([a.start, a.end, a.rank, a.yMin], i * 4);
    look.set(
      [a.tint[0], a.tint[1], a.tint[2], a.skin + (a.load ? 8 : 0)],
      i * 4,
    );
    extra.set([a.lift, a.lod], i * 2);
    radius = Math.max(
      radius,
      Math.hypot(a.ax - cx, a.az - cz),
      Math.hypot(a.bx - cx, a.bz - cz),
    );
  }
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  for (const [name, attr] of Object.entries(base.attributes))
    g.setAttribute(name, attr);
  g.setAttribute("aSeg", new InstancedBufferAttribute(seg, 4));
  g.setAttribute("aMove", new InstancedBufferAttribute(move, 4));
  g.setAttribute("aWin", new InstancedBufferAttribute(win, 4));
  g.setAttribute("aLook", new InstancedBufferAttribute(look, 4));
  g.setAttribute("aExtra", new InstancedBufferAttribute(extra, 2));
  g.userData.lods = list.map((a) => a.lod);
  g.instanceCount = countFor(g, density);
  // Hills, the Circus seats and figures grown with distance, all inside.
  g.boundingSphere = new Sphere(new Vector3(cx, 40, cz), radius + 90);
  return g;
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
    person: personGeometry(),
    cart: cartGeometry(),
    litter: litterGeometry(),
  };
  const materials: Record<Kind, MeshStandardMaterial> = {
    person: peopleMaterial(ground, 1, true),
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

  return {
    agents,
    tiles,
    ground,
    bases,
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
      for (const g of Object.values(built.bases)) g.dispose();
      for (const m of Object.values(built.materials)) m.dispose();
      built.ground.dispose();
      setAgents([]);
    };
  }, [built]);

  // The device's budget: fewer figures on slower machines.
  useEffect(() => {
    PEOPLE_STATE.density = DENSITY[quality];
    for (const t of built.tiles)
      t.geometry.instanceCount = countFor(t.geometry, PEOPLE_STATE.density);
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
