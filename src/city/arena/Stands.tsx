"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PEOPLE_STATE } from "../people/motion";
import { PLAYER } from "../walk/player";
import { eventAt } from "./events";
import type { Sitter } from "./seating";
import { FIGHT, showTime } from "./state";
import type { VenueId } from "./venues";

/**
 * The spectators, drawn here and nowhere else: a few plain shapes each, all
 * in one draw, bouncing to their feet in the shader when the stands roar.
 * The few round the player are the same people in finer shapes.
 * They are not other players. Those between the camera and the player are
 * left out, or they would fill the view.
 */

/** The finer figures: how near, and at most how many. */
const FINE = 15;
const FINE_MOST = 420;

/** Marks which part a vertex is of: 0 clothes, 1 skin, 2 arms, 3 hair. */
function part(g: BufferGeometry, n: number, y = 0) {
  const flat = g.translate(0, y, 0).toNonIndexed();
  flat.deleteAttribute("uv");
  const count = flat.attributes.position.count;
  flat.setAttribute(
    "part",
    new BufferAttribute(new Float32Array(count).fill(n), 1),
  );
  return flat;
}

function figure() {
  const body = new CylinderGeometry(0.15, 0.25, 0.68, 5, 1, true);
  body.translate(0, 0.34, 0);
  const head = new OctahedronGeometry(0.13).translate(0, 0.84, 0);
  const arm = (x: number) =>
    new PlaneGeometry(0.09, 0.4).translate(x, 0.42, 0.14);
  return mergeGeometries([
    part(body, 0),
    part(head, 1),
    part(arm(-0.22), 2),
    part(arm(0.22), 2),
  ]);
}

/** The same person, sitting in full: lap and knees, shoulders, a face. */
function fineFigure() {
  const torso = new SphereGeometry(0.2, 14, 10).scale(1.05, 1.5, 0.75);
  const neck = new CylinderGeometry(0.045, 0.055, 0.14, 8);
  const arm = (x: number) =>
    new CylinderGeometry(0.035, 0.045, 0.42, 7)
      .rotateX(-0.45)
      .translate(x, 0.36, 0.09);
  return mergeGeometries([
    part(torso.translate(0, 0.32, 0), 0),
    part(new CylinderGeometry(0.2, 0.27, 0.3, 14).translate(0, 0.15, 0.05), 0),
    // Knees, and the cloth falling from them over the step below.
    part(new BoxGeometry(0.36, 0.17, 0.4).translate(0, 0.09, 0.28), 0),
    part(
      new CylinderGeometry(0.16, 0.21, 0.42, 10, 1, true).translate(
        0,
        -0.04,
        0.36,
      ),
      0,
    ),
    part(neck.translate(0, 0.65, 0), 1),
    part(new SphereGeometry(0.1, 14, 10).scale(0.88, 1.18, 1), 1, 0.79),
    part(
      new SphereGeometry(0.108, 14, 8, 0, Math.PI * 2, 0, 1.75)
        .scale(0.92, 1.14, 1.02)
        .rotateX(-0.45),
      3,
      0.805,
    ),
    part(arm(-0.19), 2),
    part(arm(0.19), 2),
  ]);
}

function build(all: Sitter[]) {
  const uniforms = {
    uTime: { value: 0 },
    uRoar: { value: 0 },
    /** Nobody is drawn close to the line between these two. */
    uFrom: { value: new Vector3() },
    uTo: { value: new Vector3() },
    /** Where the finer figures are drawn instead. */
    uFine: { value: new Vector3(0, -1000, 0) },
  };
  const plain = crowd(figure(), all.length, uniforms, false);
  all.forEach(({ m, c }, i) => {
    plain.setMatrixAt(i, m);
    plain.setColorAt(i, c);
  });
  const fine = crowd(fineFigure(), FINE_MOST, uniforms, true);
  fine.setColorAt(0, all[0].c);
  fine.count = 0;
  const root = new Group().add(plain, fine);
  return { root, plain, fine, uniforms, all, roar: 0, shown: -1 };
}

type Uniforms = Record<string, { value: number | Vector3 }>;

function crowd(
  geometry: BufferGeometry,
  most: number,
  uniforms: Uniforms,
  fine: boolean,
) {
  const material = new MeshLambertMaterial();
  // Two shaders from one function: three must not take them for the same.
  material.customProgramCacheKey = () => `stands:${fine}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float part;
        uniform float uTime;
        uniform float uRoar;
        uniform vec3 uFrom;
        uniform vec3 uTo;
        uniform vec3 uFine;`,
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        vec3 seat = instanceMatrix[3].xyz;
        float luck = fract(sin(dot(seat.xz, vec2(12.99, 78.23))) * 43758.55);
        if (part > 0.5) vColor.rgb = mix(vec3(0.52, 0.3, 0.18), vec3(0.2, 0.1, 0.06), luck);
        if (part > 2.5) vColor.rgb = mix(vec3(0.03, 0.02, 0.012), vec3(0.12, 0.06, 0.03), luck);`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float up = smoothstep(luck * 0.8, luck * 0.8 + 0.25, uRoar);
        float hop = abs(sin(uTime * (5.0 + luck * 3.0) + luck * 40.0));
        transformed.y += up * (0.28 + 0.14 * hop);
        if (part > 1.5 && part < 2.5) transformed.y += up * 0.34;
        // Sitting still, they shift about a little.
        transformed.x += 0.03 * sin(uTime * 0.7 + luck * 50.0) * position.y;
        vec3 here = (modelMatrix * vec4(seat, 1.0)).xyz + vec3(0.0, 0.5, 0.0);
        vec3 line = uTo - uFrom;
        float along = clamp(dot(here - uFrom, line) / max(dot(line, line), 0.01), 0.0, 1.0);
        if (distance(here, uFrom + line * along) < 1.3) transformed = vec3(0.0);
        ${fine ? "" : "if (distance(here, uFine) < FINE_REACH) transformed = vec3(0.0);".replace("FINE_REACH", FINE.toFixed(1))}`,
      );
  };
  const mesh = new InstancedMesh(geometry, material, most);
  mesh.frustumCulled = false;
  mesh.receiveShadow = fine;
  mesh.castShadow = false;
  mesh.name = "stands";
  return mesh;
}

const at = new Vector3();

export default function Stands({
  venue,
  seats,
  roar,
}: {
  venue?: VenueId;
  /** How loud they are, 0 to 1, if not as the venue's show has it. */
  roar?: () => number;
  /** Who sits where, in the venue's own frame. */
  seats: () => Sitter[];
}) {
  const made = useMemo(() => build(seats()), [seats]);
  useEffect(
    () => () => {
      for (const mesh of [made.plain, made.fine]) {
        mesh.geometry.dispose();
        (mesh.material as MeshLambertMaterial).dispose();
        mesh.dispose();
      }
    },
    [made],
  );

  useFrame((state, dt) => {
    // Fewer on weaker devices.
    made.plain.count = Math.floor(
      made.all.length * Math.max(0.35, PEOPLE_STATE.density),
    );
    const u = made.uniforms;
    // The finer ones, picked again as the player moves.
    const f = u.uFine.value;
    if (
      f.distanceTo(at.set(PLAYER.x, PLAYER.y, PLAYER.z)) > 2 ||
      Math.abs(made.plain.count - made.shown) > made.all.length * 0.02
    ) {
      f.copy(at);
      made.shown = made.plain.count;
      let n = 0;
      made.root.updateWorldMatrix(true, false);
      for (let i = 0; i < made.shown && n < FINE_MOST; i++) {
        const { m, c } = made.all[i];
        at.setFromMatrixPosition(m).applyMatrix4(made.root.matrixWorld);
        at.y += 0.5;
        if (at.distanceTo(f) >= FINE) continue;
        made.fine.setMatrixAt(n, m);
        made.fine.setColorAt(n, c);
        n++;
      }
      made.fine.count = n;
      made.fine.instanceMatrix.needsUpdate = true;
      if (made.fine.instanceColor) made.fine.instanceColor.needsUpdate = true;
    }
    const want = roar?.() ?? (venue ? eventAt(venue, showTime()).roar() : 0);
    made.roar += (want - made.roar) * Math.min(1, dt * 5);
    u.uRoar.value = made.roar;
    u.uTime.value = state.clock.elapsedTime;
    u.uTo.value.set(PLAYER.x, PLAYER.y + 1, PLAYER.z);
    // Watching from close by, the camera is out over the sand.
    const near =
      FIGHT.on &&
      Math.hypot(PLAYER.look[0] - PLAYER.x, PLAYER.look[2] - PLAYER.z) > 1;
    if (near) u.uFrom.value.copy(u.uTo.value);
    else u.uFrom.value.copy(state.camera.position);
  });

  return <primitive object={made.root} />;
}
