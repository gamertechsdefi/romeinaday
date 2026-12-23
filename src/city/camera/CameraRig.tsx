"use client";

import { CameraControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useRef } from "react";
import { Box3, type PerspectiveCamera, Vector3 } from "three";
import { FOOTPRINTS } from "../data/footprints";
import { LANDMARK_BY_ID } from "../data/landmarks";
import { INITIAL_VIEW } from "../data/layout";
import { footprintRadius } from "../landmarks/outline";
import { readHash, writeHash } from "../lib/hash";
import { agentAt } from "../people/agents";
import { agentPosition, PEOPLE_CLOCK } from "../people/motion";
import { city, getCity, subscribeCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";

/** The camera's focus point stays roughly inside the Aurelian Walls. */
const BOUNDS = new Box3(
  new Vector3(-3200, 0, -3200),
  new Vector3(3200, 150, 3600),
);

/** The focus point floats this far above the ground beneath it. */
const TARGET_LIFT = 10;
/** The camera never comes closer than this to the ground beneath it. */
const MIN_CLEARANCE = 40;

/** How far back and up the camera rises when the player leaves the streets. */
const RISE = 220;

/** How close the camera comes to follow someone through the streets. */
const FOLLOW_DISTANCE = 140;

/** Camera easing: brisk under the user's hand, slower for a flight. */
const SMOOTH = 0.35;
const FLIGHT_SMOOTH = 0.9;

/** Must match the Canvas camera in Scene.tsx. */
export const FOV = 40;
/** Pixels the side panel covers on wide screens, margin included. */
const PANEL_WIDE = 368 + 24;
/** Share of the height the bottom sheet covers on phones. */
const PANEL_SHEET = 0.48;

/** By default monuments are seen from the same side as the opening view. */
const DEFAULT_FROM = (() => {
  const dx = INITIAL_VIEW.position[0] - INITIAL_VIEW.target[0];
  const dz = INITIAL_VIEW.position[2] - INITIAL_VIEW.target[2];
  const l = Math.hypot(dx, dz);
  return [dx / l, dz / l] as const;
})();
const DEFAULT_ELEVATION = 0.55;

type View = {
  position: [number, number, number];
  target: [number, number, number];
};

/** Where to put the camera to frame a landmark. */
export function viewFor(id: string): View | null {
  const landmark = LANDMARK_BY_ID.get(id);
  if (landmark?.camera) return landmark.camera;
  const f = FOOTPRINTS.find((p) => p.id === id);
  if (!f) return null;
  const v = landmark?.view ?? {};
  const distance = v.distance ?? footprintRadius(f) * 2.4 + 100;
  const elevation = v.elevation ?? DEFAULT_ELEVATION;
  const [fx, fz] = v.from ?? DEFAULT_FROM;
  const l = Math.hypot(fx, fz) || 1;
  const ty = groundAt(f.x, f.z) + TARGET_LIFT;
  const flat = Math.cos(elevation) * distance;
  return {
    target: [f.x, ty, f.z],
    position: [
      f.x + (fx / l) * flat,
      ty + Math.sin(elevation) * distance,
      f.z + (fz / l) * flat,
    ],
  };
}

/** Phones are narrow and see less sideways: stand further back there. */
function fitScreen(view: View): View {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const k = w < 640 ? Math.max(1, (1.1 * h) / w) : 1;
  const [tx, ty, tz] = view.target;
  const [px, py, pz] = view.position;
  return {
    target: view.target,
    position: [tx + (px - tx) * k, ty + (py - ty) * k, tz + (pz - tz) * k],
  };
}

/**
 * The info panel covers part of the screen: the right-hand column on wide
 * screens, the bottom half as a sheet on phones (see ui/InfoPanel). The lens
 * is shifted, as a tilt-shift camera would, so the monument sits in the
 * middle of what is left uncovered. Unlike moving the camera, that can never
 * push it into a hillside. Returns the shift in CSS pixels.
 */
function panelShift(): [number, number] {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return w >= 640 ? [PANEL_WIDE / 2, 0] : [0, h * PANEL_SHEET * 0.5];
}

const target = new Vector3();
const eye = new Vector3();
const walker = new Vector3();

type Props = {
  /** A DOM element to rotate so its arrow keeps pointing north. */
  compassRef: RefObject<HTMLDivElement | null>;
};

/** The lens shift now and where it is easing to, in CSS pixels. */
const lens = {
  now: [0, 0] as [number, number],
  want: [0, 0] as [number, number],
};

export default function CameraRig({ compassRef }: Props) {
  const controls = useRef<CameraControls>(null);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    c.setBoundary(BOUNDS);
    // Right-drag and two-finger drag slide across the ground like a map,
    // instead of moving the camera up and down.
    const { ACTION } = c.constructor as unknown as {
      ACTION: { SCREEN_PAN: 4; TOUCH_DOLLY_SCREEN_PAN: 8192 };
    };
    c.mouseButtons.right = ACTION.SCREEN_PAN;
    // camera-controls' own typings leave this action out of the touch union.
    c.touches.two = ACTION.TOUCH_DOLLY_SCREEN_PAN as typeof c.touches.two;
    c.setLookAt(...INITIAL_VIEW.position, ...INITIAL_VIEW.target, false);
    // A view can be linked: #view=x,y,z,targetX,targetY,targetZ
    const v = readHash("view")?.split(",").map(Number);
    if (v?.length === 6 && v.every(Number.isFinite)) {
      c.setLookAt(v[0], v[1], v[2], v[3], v[4], v[5], false);
    } else if (PLAYER.placed) {
      // Back up from the streets: rise over the spot, looking the same way.
      const [ex, , ez] = PLAYER.eye;
      const [lx, ly, lz] = PLAYER.look;
      const l = Math.hypot(ex - lx, ez - lz) || 1;
      c.setLookAt(
        lx + ((ex - lx) / l) * RISE,
        ly + RISE,
        lz + ((ez - lz) / l) * RISE,
        lx,
        ly,
        lz,
        false,
      );
    }
  }, []);

  // Fly to whatever is selected, and back out for the overview.
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const fly = (view: View, framed: boolean) => {
      const v = framed ? fitScreen(view) : view;
      c.smoothTime = FLIGHT_SMOOTH;
      c.setLookAt(...v.position, ...v.target, true);
    };
    // Taking hold of the camera ends the flight's slow easing.
    const takeOver = () => {
      c.smoothTime = SMOOTH;
    };
    c.addEventListener("controlstart", takeOver);
    c.addEventListener("rest", takeOver);

    let { selected, overview, following } = getCity();
    const unsubscribe = subscribeCity(() => {
      const s = getCity();
      if (s.following !== following) {
        following = s.following;
        // Come down into the street; the frame loop keeps them in view.
        if (following) {
          c.smoothTime = FLIGHT_SMOOTH;
          c.dollyTo(FOLLOW_DISTANCE, true);
        }
      }
      if (s.selected !== selected) {
        selected = s.selected;
        const view = selected && viewFor(selected);
        if (view) fly(view, true);
        lens.want = selected ? panelShift() : [0, 0];
        // Keep the address bar linkable: #landmark=colosseum
        writeHash("landmark", selected);
      }
      if (s.overview !== overview) {
        overview = s.overview;
        fly(INITIAL_VIEW, false);
      }
    });

    // A landmark can be linked too: #landmark=pantheon
    const linked = readHash("landmark");
    if (linked && LANDMARK_BY_ID.has(linked)) city.select(linked);

    return () => {
      unsubscribe();
      c.removeEventListener("controlstart", takeOver);
      c.removeEventListener("rest", takeOver);
    };
  }, []);

  useFrame(({ camera, size }, dt) => {
    const c = controls.current;
    if (!c) return;

    // Ease the lens shift towards where the panel wants it. It is set every
    // frame while shifted, so it follows the canvas when the window resizes.
    const [nx, ny] = lens.now;
    const [wx, wy] = lens.want;
    if (Math.abs(wx - nx) + Math.abs(wy - ny) < 0.5) lens.now = [wx, wy];
    else {
      const t = 1 - Math.exp(-dt * 4);
      lens.now = [nx + (wx - nx) * t, ny + (wy - ny) * t];
    }
    const cam = camera as PerspectiveCamera;
    if (lens.now[0] !== 0 || lens.now[1] !== 0) {
      cam.setViewOffset(
        size.width,
        size.height,
        ...lens.now,
        size.width,
        size.height,
      );
    } else if (cam.view?.enabled) cam.clearViewOffset();

    // Keep the focus point riding on the terrain, so orbiting over a hill
    // pivots on the hilltop rather than a point buried inside it; or on the
    // person being followed.
    c.getTarget(target, true);
    const { following, person } = getCity();
    const agent = following && person !== null ? agentAt(person) : undefined;
    const ground = groundAt(target.x, target.z) + TARGET_LIFT;
    if (agent) {
      agentPosition(agent, PEOPLE_CLOCK.value, walker);
      c.moveTo(walker.x, walker.y + 2, walker.z, true);
    } else if (Math.abs(ground - target.y) > 0.5) {
      c.moveTo(target.x, ground, target.z, true);
    }

    // And keep the camera itself above the ground: tilt up towards overhead
    // as far as needed.
    c.getPosition(eye, true);
    const floor = groundAt(eye.x, eye.z) + MIN_CLEARANCE;
    if (eye.y < floor) {
      const distance = eye.distanceTo(target);
      const polar = Math.acos(
        Math.min(1, Math.max(-1, (floor - ground) / distance)),
      );
      if (polar < c.polarAngle) c.rotatePolarTo(polar, true);
    }

    const el = compassRef.current;
    if (el) el.style.transform = `rotate(${c.azimuthAngle}rad)`;
  });

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={90}
      maxDistance={7000}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI * 0.43}
      smoothTime={SMOOTH}
      dollySpeed={0.6}
      dollyToCursor
    />
  );
}
