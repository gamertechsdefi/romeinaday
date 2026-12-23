"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import type { Group, PerspectiveCamera } from "three";
import { museumAt } from "../artifact/interact";
import Museum from "../artifact/Museum";
import { FOOTPRINTS } from "../data/footprints";
import { interactionAt } from "../life/interact";
import LifeProps from "../life/LifeProps";
import { limits } from "../life/model";
import { getLife, lifeActions, moveFlags, useLife } from "../life/store";
import { MOVE_RATE } from "../net/protocol";
import { city, getCity } from "../state/store";
import { groundAt } from "../world/heightfield";
import Citizen, { newPose } from "./Citizen";
import { INPUT, releasePad, setTouch } from "./input";
import Others from "./Others";
import { createWalk, loadPhysics, type Walk } from "./physics";
import { PLAYER, SPAWN } from "./player";
import { type Seat, seatAt } from "./seats";
import Townspeople from "./Townspeople";
import { takeWarp } from "./warp";

/**
 * The Forum's notice board (the acta diurna, posted before the Rostra, on
 * the square: u = -125 along the Forum's axis, see landmarks/heart.ts):
 * within a few strides of it, E reads the city's prices and news.
 */
const NOTICES = (() => {
  const f = FOOTPRINTS.find((p) => p.id === "forum");
  const u = -125;
  return f
    ? { x: f.x + u * Math.cos(f.rot), z: f.z + u * Math.sin(f.rot), r: 14 }
    : { x: 0, z: 0, r: 14 };
})();
function atNoticeBoard(x: number, z: number) {
  return Math.hypot(x - NOTICES.x, z - NOTICES.z) < NOTICES.r;
}

/** Metres per second: an easy walk, and a run. */
const WALK_SPEED = 1.4;
const RUN_SPEED = 4.6;

/** Camera distance behind the player, and how far it may zoom. */
const NEAR_ZOOM = 2.2;
const FAR_ZOOM = 16;
/** Camera pitch limits, radians above the horizontal. */
const LOW = -0.35;
const HIGH = 1.3;
/** The camera's near plane in the street; the sky view uses 5 m. */
const STREET_NEAR = 0.3;
const SKY_NEAR = 5;

/** Eye height the camera looks at, above the feet; and when seated. */
const HEAD = 1.55;
const SEATED_HEAD = 1.5;

const KEYS = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  run: ["ShiftLeft", "ShiftRight"],
  jump: ["Space"],
  sit: ["KeyE"],
  eat: ["KeyF"],
  travel: ["KeyT"],
  map: ["KeyM"],
  alt: ["KeyR"],
};

function typing(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SELECT" ||
      el.isContentEditable)
  );
}

/** Shortest turn from angle a to angle b. */
function turn(a: number, b: number) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/**
 * On foot in the streets: the player, their collision with the city, and a
 * camera that follows behind. Mounted in place of the sky camera.
 */
export default function Walker() {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const [walk, setWalk] = useState<Walk | null>(null);
  // In a life, the body is the character's own.
  const character = useLife((s) =>
    s.living ? (s.life?.character ?? null) : null,
  );

  const figure = useRef<Group>(null);
  const pose = useRef(newPose());
  /** Seated: where, and where to stand again after. */
  const seated = useRef<{ seat: Seat; stand: [number, number, number] } | null>(
    null,
  );
  const sitPressed = useRef(false);
  const altPressed = useRef(false);
  const sendClock = useRef(0);
  const airborne = useRef(0);
  const shownY = useRef(0);

  const pressed = useRef(new Set<string>());
  const jump = useRef(false);
  /** Camera orbit: the camera stands at this yaw from the player (0 = south). */
  const orbit = useRef({ yaw: 1.135, pitch: 0.22, distance: 6, shown: 6 });
  const motion = useRef({ vx: 0, vz: 0 });

  // Load the physics and lay out the collision around the player.
  useEffect(() => {
    let cancelled = false;
    let made: Walk | null = null;
    loadPhysics().then(() => {
      if (cancelled) return;
      const from = PLAYER.placed ? PLAYER : SPAWN;
      made = createWalk(
        scene,
        from.x,
        from.z,
        PLAYER.placed ? (PLAYER.standFrom ?? undefined) : undefined,
      );
      PLAYER.standFrom = null;
      if (!PLAYER.placed) {
        // Facing down the Sacred Way, towards the Forum.
        PLAYER.yaw = -2.006;
        orbit.current.yaw = 1.135;
      } else {
        orbit.current.yaw = PLAYER.yaw + Math.PI;
      }
      PLAYER.placed = true;
      // For tests and debugging in development: `__walk.state` is where the
      // player stands.
      if (process.env.NODE_ENV !== "production") {
        (window as unknown as { __walk: Walk }).__walk = made;
      }
      setWalk(made);
      city.setWalkReady(true);
    });
    return () => {
      cancelled = true;
      made?.dispose();
      city.setWalkReady(false);
      city.setWalkHint(null);
    };
  }, [scene]);

  // A close near plane for the street; the sky view keeps a far one, which
  // is kinder to its depth precision.
  useEffect(() => {
    camera.near = STREET_NEAR;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    return () => {
      camera.near = SKY_NEAR;
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  // Keyboard: move, run, jump; M for the map; Esc closes what is open.
  useEffect(() => {
    const all = new Set(Object.values(KEYS).flat());
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        // The streets are the game: Esc only closes what is open on top
        // (a monument's story closes itself, see InfoPanel).
        const s = getCity();
        if (getLife().travelling) lifeActions.showTravel(false);
        else if (s.mapOpen) city.openMap(false);
        else if (s.economyOpen) city.openEconomy(false);
        return;
      }
      if (!all.has(e.code)) return;
      e.preventDefault();
      setTouch(false);
      // The first step into the streets puts the landing page away.
      if (getCity().landing) city.showLanding(false);
      if (KEYS.jump.includes(e.code) && !e.repeat) jump.current = true;
      if (KEYS.sit.includes(e.code) && !e.repeat) sitPressed.current = true;
      if (KEYS.alt.includes(e.code) && !e.repeat) altPressed.current = true;
      if (KEYS.eat.includes(e.code) && !e.repeat)
        lifeActions.act({ type: "eat" });
      if (KEYS.travel.includes(e.code) && !e.repeat)
        lifeActions.showTravel(!getLife().travelling);
      if (KEYS.map.includes(e.code) && !e.repeat)
        city.openMap(!getCity().mapOpen);
      pressed.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => pressed.current.delete(e.code);
    const blur = () => {
      pressed.current.clear();
      releasePad();
    };
    // Capture, so this sees the state before a panel's own Esc handler runs.
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Pointer: drag to look around; scroll, or pinch, to come closer or stand
  // back. Only fingers that came down on the view count: another may be on
  // the walking pad at the same time.
  useEffect(() => {
    const el = gl.domElement;
    const fingers = new Map<number, [number, number]>();
    // Or the browser takes the drag for a scroll.
    const touchAction = el.style.touchAction;
    el.style.touchAction = "none";
    const zoom = (by: number) => {
      const o = orbit.current;
      o.distance = Math.min(FAR_ZOOM, Math.max(NEAR_ZOOM, o.distance * by));
    };
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
    };
    const down = (e: PointerEvent) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
    };
    const move = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId);
      if (!last) return;
      if (e.buttons === 0) {
        fingers.delete(e.pointerId);
        return;
      }
      if (fingers.size > 1) {
        const before = spread();
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        zoom(before / spread());
        return;
      }
      const o = orbit.current;
      o.yaw -= (e.clientX - last[0]) * 0.005;
      o.pitch = Math.min(
        HIGH,
        Math.max(LOW, o.pitch + (e.clientY - last[1]) * 0.004),
      );
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
    };
    const wheel = (e: WheelEvent) => zoom(Math.exp(e.deltaY * 0.001));
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: true });
    return () => {
      el.style.touchAction = touchAction;
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [gl]);

  useFrame((_, delta) => {
    if (!walk) return;
    const dt = Math.min(delta, 0.1);

    // Put somewhere by the life (home at night, or a journey's end).
    const lifeTp = getLife().teleport;
    const tp = lifeTp ?? takeWarp();
    if (tp) {
      walk.warp(tp.x, tp.z, tp.y);
      motion.current.vx = 0;
      motion.current.vz = 0;
      shownY.current = walk.state.y;
      PLAYER.yaw = tp.yaw;
      orbit.current.yaw = tp.yaw + Math.PI;
      seated.current = null;
      pose.current.sit = false;
      if (lifeTp) lifeActions.teleported();
    }
    const keys = pressed.current;
    const held = (k: string[]) => k.some((c) => keys.has(c));
    const o = orbit.current;

    // Input, turned to follow the camera: forward is away from it.
    const ahead =
      Number(held(KEYS.forward)) - Number(held(KEYS.back)) + INPUT.y;
    const side = Number(held(KEYS.right)) - Number(held(KEYS.left)) + INPUT.x;
    if (INPUT.jump) jump.current = true;
    if (INPUT.use) sitPressed.current = true;
    if (INPUT.alt) altPressed.current = true;
    INPUT.jump = false;
    INPUT.use = false;
    INPUT.alt = false;
    const fx = -Math.sin(o.yaw);
    const fz = -Math.cos(o.yaw);
    let dx = fx * ahead - fz * side;
    let dz = fz * ahead + fx * side;
    // A life sets limits: no running under a sack, or when faint.
    const lived = getLife();
    const life = lived.living ? lived.life : null;
    // Asleep in bed, or the travel panel or the map open: the body stays put.
    if (lived.asleep || lived.travelling || getCity().mapOpen) {
      dx = 0;
      dz = 0;
      jump.current = false;
    }
    const len = Math.hypot(dx, dz);
    const can = life ? limits(life) : { canRun: true, canJump: true, pace: 1 };
    if (!can.canJump) jump.current = false;
    const speed =
      len > 0
        ? ((held(KEYS.run) || INPUT.run) && can.canRun
            ? RUN_SPEED
            : WALK_SPEED) * can.pace
        : 0;
    if (len > 0) {
      dx /= len;
      dz /= len;
    }
    const m = motion.current;
    const p = pose.current;
    const moving = ahead !== 0 || side !== 0 || jump.current;

    // Seated: any move gets up again, once the body has finished sitting.
    if (seated.current) {
      if ((moving || sitPressed.current) && !p.busy) p.sit = false;
      if (!p.seated && !p.sit) {
        // Up again, back where we stood.
        const [x, y, z] = seated.current.stand;
        walk.state.x = x;
        walk.state.y = y;
        walk.state.z = z;
        seated.current = null;
      }
    }
    sitPressed.current = sitPressed.current && !seated.current;

    const s = walk.state;
    if (!seated.current) {
      const ease = 1 - Math.exp(-dt * 10);
      m.vx += (dx * speed - m.vx) * ease;
      m.vz += (dz * speed - m.vz) * ease;
      walk.move({ vx: m.vx, vz: m.vz, jump: jump.current }, dt);

      // Face the way we're going.
      if (Math.hypot(m.vx, m.vz) > 0.2) {
        const want = Math.atan2(m.vx, m.vz);
        PLAYER.yaw += turn(PLAYER.yaw, want) * (1 - Math.exp(-dt * 12));
      }

      // Something to do here, in a life: E does it. Else a row of seats
      // underfoot: offer it, and sit on E.
      const c = getCity();
      const doing = interactionAt(s.x, s.z, c.hour, c.economy.index.wheat);
      // In the museum: an exhibit to go out to, a placement to look into.
      const museum = doing ? null : museumAt(s.x, s.z);
      // On the Forum: the notice board, with the day's prices and news.
      const notices = !doing && !museum && atNoticeBoard(s.x, s.z);
      const seat =
        !doing && !museum && !notices && s.grounded
          ? seatAt(s.x, s.y, s.z)
          : null;
      city.setWalkHint(
        doing
          ? doing.hint
          : museum
            ? museum.hint
            : notices
              ? "E · Read the notices: prices and news"
              : seat
                ? "E · Take a seat"
                : null,
        doing?.alt?.hint,
      );
      if (doing?.alt?.action && altPressed.current) {
        lifeActions.act(doing.alt.action);
      } else if (doing?.action && sitPressed.current) {
        lifeActions.act(doing.action);
      } else if (museum?.run && sitPressed.current) {
        museum.run();
      } else if (notices && sitPressed.current) {
        city.openEconomy(!c.economyOpen);
      } else if (seat && sitPressed.current) {
        seated.current = { seat, stand: [s.x, s.y, s.z] };
        p.sit = true;
        m.vx = 0;
        m.vz = 0;
        city.setWalkHint("Move to stand up");
      }
    }
    jump.current = false;
    sitPressed.current = false;
    altPressed.current = false;

    // Off the ground for more than a moment: a jump or a fall.
    airborne.current = s.grounded ? 0 : airborne.current + dt;
    p.airborne = airborne.current > 0.12;
    p.speed = seated.current ? 0 : s.speed;
    p.load = !!life?.carrying;
    p.basket = !!life?.basket;

    const sitting = seated.current?.seat;
    if (sitting) {
      PLAYER.yaw += turn(PLAYER.yaw, sitting.yaw) * (1 - Math.exp(-dt * 12));
    }
    const fx0 = sitting ? sitting.x : s.x;
    const fz0 = sitting ? sitting.z : s.z;
    // Ease the body (and the camera) over each step's rise, rather than
    // popping up a stair a step at a time.
    const fy = sitting ? sitting.y : s.y;
    const lag = fy - shownY.current;
    shownY.current =
      Math.abs(lag) > 0.6
        ? fy
        : shownY.current + lag * (1 - Math.exp(-dt * 16));
    const fy0 = shownY.current;
    PLAYER.x = fx0;
    PLAYER.y = fy0;
    PLAYER.z = fz0;
    const g = figure.current;
    if (g) {
      g.position.set(fx0, fy0, fz0);
      g.rotation.y = PLAYER.yaw;
    }

    // The camera, behind and above, pulled in front of any wall between.
    const hx = fx0;
    const hy = fy0 + (sitting ? SEATED_HEAD : HEAD);
    const hz = fz0;
    const cp = Math.cos(o.pitch);
    const ox = Math.sin(o.yaw) * cp;
    const oy = Math.sin(o.pitch);
    const oz = Math.cos(o.yaw) * cp;
    const room = walk.clearance(hx, hy, hz, ox, oy, oz, o.distance) - 0.25;
    const want = Math.max(0.4, Math.min(o.distance, room));
    // Snap in at once when blocked; ease back out.
    o.shown =
      want < o.shown
        ? want
        : o.shown + (want - o.shown) * (1 - Math.exp(-dt * 4));
    let ex = hx + ox * o.shown;
    let ey = hy + oy * o.shown;
    let ez = hz + oz * o.shown;
    ey = Math.max(ey, groundAt(ex, ez) + 0.3);
    if (!Number.isFinite(ex + ey + ez)) {
      ex = hx;
      ey = hy + 2;
      ez = hz + 4;
    }
    camera.position.set(ex, ey, ez);
    camera.lookAt(hx, hy, hz);
    PLAYER.eye = [ex, ey, ez];
    PLAYER.look = [hx, hy, hz];

    // In a life: where we are, for the server and the other players.
    if (life) {
      sendClock.current += dt;
      if (sendClock.current >= 1 / MOVE_RATE) {
        sendClock.current = 0;
        lifeActions.move({
          x: fx0,
          y: fy0,
          z: fz0,
          yaw: PLAYER.yaw,
          speed: p.speed,
          flags: moveFlags({ airborne: p.airborne, sitting: !!sitting }),
        });
      }
    }
  });

  return (
    <>
      <group ref={figure} visible={walk !== null}>
        <Suspense fallback={null}>
          <Citizen pose={pose.current} character={character} />
        </Suspense>
      </group>
      {walk && (
        <Suspense fallback={null}>
          <Townspeople walk={walk} />
          <LifeProps walk={walk} />
          <Museum />
          <Others />
        </Suspense>
      )}
    </>
  );
}
