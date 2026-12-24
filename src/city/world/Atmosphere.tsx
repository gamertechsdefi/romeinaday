"use client";

import type { CameraControls } from "@react-three/drei";
import { Environment, Sky } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  type BoxGeometry,
  type DirectionalLight,
  type FogExp2,
  type HemisphereLight,
  type Mesh,
  Object3D,
  type ShaderMaterial,
  Vector3,
} from "three";
import { getCity, useCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { LAMPS, smooth, sunAt } from "./sun";

/** Warm haze that swallows the outskirts (its noon colour). */
export const HAZE = "#dad9d0";

const SKY = {
  turbidity: 7,
  rayleigh: 1.4,
  mieCoefficient: 0.006,
  mieDirectionalG: 0.85,
};

/** The shadow map's size, in texels a side. */
const SHADOW_MAP = 2048;
/**
 * Half-widths the shadow map may cover, in metres. Coarse steps, so the
 * shadows don't swim while zooming.
 */
const SHADOW_EXTENTS = [450, 700, 1050, 1600, 2400, 3600];
/** On foot: sharp shadows near the player, none far down the street. */
const STREET_SHADOW_EXTENT = 220;
const LIGHT_DISTANCE = 4000;
const UP = new Vector3(0, 1, 0);

const target = new Vector3();
const eye = new Vector3();
const centre = new Vector3();
const right = new Vector3();
const lightUp = new Vector3();
const forward = new Vector3();

/** The sky, the sun and its shadows, the haze: all following the hour. */
export default function Atmosphere() {
  // The image-based light is captured again every quarter hour of sky.
  const envHour = useCity((s) => Math.round(s.hour * 4) / 4);
  const envSun = useMemo(() => sunAt(envHour), [envHour]);

  const sky = useRef<Mesh<BoxGeometry, ShaderMaterial>>(null);
  const light = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const fog = useRef<FogExp2>(null);
  const focus = useMemo(() => new Object3D(), []);
  const sun = useMemo(() => sunAt(getCity().hour), []);
  const shown = useRef({ hour: Number.NaN, extent: 0 });

  useFrame(({ controls, camera }) => {
    const l = light.current;
    if (!l) return;

    const hour = getCity().hour;
    if (hour !== shown.current.hour) {
      shown.current.hour = hour;
      sunAt(hour, sun);
      sky.current?.material.uniforms.sunPosition.value.copy(sun.direction);
      l.color.copy(sun.light);
      l.intensity = sun.intensity;
      fog.current?.color.copy(sun.haze);
      if (hemi.current) {
        hemi.current.color.copy(sun.sky);
        hemi.current.intensity = sun.ambient;
      }
      LAMPS.value = sun.lamps;
    }

    // Fit the shadow map to what the camera is looking at: tight and sharp
    // close up, the whole city from afar.
    // In the streets there are no sky controls: fit it around the player,
    // tighter than the sky view ever goes.
    const c = controls as CameraControls | null;
    const street = !c && getCity().walking;
    if (c) {
      c.getTarget(target, false);
      c.getPosition(eye, false);
    } else if (street) {
      // Where the camera looks: the player, or the fight watched close by.
      target.set(PLAYER.look[0], PLAYER.y, PLAYER.look[2]);
      eye.copy(camera.position);
    }
    const distance = c ? eye.distanceTo(target) : 3500;
    const want = distance * 1.1;
    const extent = street
      ? STREET_SHADOW_EXTENT
      : (SHADOW_EXTENTS.find((e) => e >= want) ??
        SHADOW_EXTENTS[SHADOW_EXTENTS.length - 1]);

    // Centre it a little beyond the focus point, where more of the view is.
    centre.copy(c || street ? target : focus.position);
    if (c || street) {
      forward.subVectors(target, eye).setY(0);
      if (forward.lengthSq() > 1) {
        centre.addScaledVector(forward.normalize(), extent * 0.35);
      }
    }

    // Snap the centre to whole shadow texels, as the sun sees them, so the
    // shadow edges hold still while the camera moves.
    const texel = (2 * extent) / SHADOW_MAP;
    forward.copy(sun.direction).negate();
    right.crossVectors(forward, UP).normalize();
    lightUp.crossVectors(right, forward);
    const u = Math.round(centre.dot(right) / texel) * texel;
    const v = Math.round(centre.dot(lightUp) / texel) * texel;
    const w = centre.dot(forward);
    centre
      .copy(right)
      .multiplyScalar(u)
      .addScaledVector(lightUp, v)
      .addScaledVector(forward, w);

    focus.position.copy(centre);
    focus.updateMatrixWorld();
    l.position.copy(centre).addScaledVector(sun.direction, LIGHT_DISTANCE);

    if (extent !== shown.current.extent) {
      shown.current.extent = extent;
      const cam = l.shadow.camera;
      cam.left = -extent;
      cam.right = extent;
      cam.top = extent;
      cam.bottom = -extent;
      cam.updateProjectionMatrix();
      l.shadow.normalBias = Math.max(0.25, texel * 0.9);
    }
  });

  return (
    <>
      <Sky ref={sky} distance={30000} sunPosition={sun.direction} {...SKY} />
      {/* Image-based light made from our own sky: nothing is downloaded. */}
      <Environment
        frames={1}
        resolution={128}
        environmentIntensity={0.25 + 0.2 * smooth(0, 0.3, envSun.elevation)}
      >
        <Sky distance={500} sunPosition={envSun.direction.toArray()} {...SKY} />
      </Environment>

      <fogExp2 ref={fog} attach="fog" args={[HAZE, 0.00012]} />

      <primitive object={focus} />
      <directionalLight
        ref={light}
        target={focus}
        castShadow
        shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]}
        shadow-camera-near={100}
        shadow-camera-far={9000}
        shadow-bias={-0.0004}
      />
      <hemisphereLight ref={hemi} args={["#cfdcea", "#8a7a5c", 0.2]} />
    </>
  );
}
