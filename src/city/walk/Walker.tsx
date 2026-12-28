"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Group, PerspectiveCamera } from "three";
import { DUEL, duelStep, shieldNow } from "../arena/duel";
import { RING } from "../arena/ring";
import { FIGHT } from "../arena/state";
import { VENUES, type VenueId, venueBy, venueIn } from "../arena/venues";
import { bannerAt, museumAt } from "../artifact/interact";
import Museum from "../artifact/Museum";
import { floorHint } from "../artifact/plan";
import { BALLOON, DECK, fly, SKY } from "../balloon/flight";
import { climbOut, dropBalloon, flyBack } from "../balloon/state";
import { AFT, BOAT, STANDS, scull } from "../boat/boat";
import { FLEET } from "../boat/fleet";
import { jetties } from "../boat/place";
import { CAR, raceOn } from "../circus/car";
import { drive, driveAt } from "../circus/drive";
import { CIRCUS_AT, circusToWorld } from "../circus/place";
import { trackBlocks } from "../circus/track";
import Buildings from "../crime/Buildings";
import {
  DODGE_GAP_S,
  DODGE_S,
  HANDS,
  HOLD_S,
  readHands,
  rest,
  SPRING,
  type Stance,
} from "../crime/moves";
import { HEAT } from "../crime/rules";
import {
  CRIME,
  crimeNow,
  forgetCrime,
  heatNow,
  jailed,
  kitNow,
  laidLow,
  note,
  openPanel,
  wrong,
} from "../crime/state";
import { cellSpot, station } from "../crime/station";
import Watch from "../crime/Watch";
import { FOOTPRINTS } from "../data/footprints";
import Bleeding from "../fx/Bleeding";
import {
  DUST,
  HOME,
  inHome,
  inRoom,
  LYING,
  prayerYaw,
  toYaw,
  vicusGround,
} from "../homes/plan";
import { owns } from "../homes/rules";
import {
  AT as DOING,
  homely,
  homeNow,
  homeStep,
  leaveHome,
  showHome,
} from "../homes/state";
import { TRACK_Y } from "../landmarks/circusPlan";
import { interactionAt } from "../life/interact";
import LifeProps from "../life/LifeProps";
import { type Character, canRide, limits } from "../life/model";
import { lifePlaces, placeAt } from "../life/places";
import { getLife, lifeActions, moveFlags, useLife } from "../life/store";
import { serverNow } from "../net/presence";
import { MOVE_RATE } from "../net/protocol";
import { allAgents } from "../people/agents";
import { BARGES } from "../people/barges";
import { boatNear, type Doing, doingAt } from "../play/doings";
import Scenes from "../play/Scenes";
import {
  driveDone,
  driveStep,
  fightOn,
  LINE,
  leaveDrive,
  lineStep,
  type Mode,
  playNow,
  setAfloat,
  setAloft,
  setMode,
  startFight,
  stopPlaying,
} from "../play/state";
import { BOARD, CART, cartLook, LONG, reinCart } from "../ride/cart";
import { dropHorse, herd } from "../ride/herd";
import {
  HORSE,
  lookAhead,
  rein,
  SADDLE,
  setHorseState,
  withinReach,
} from "../ride/horse";
import Rails from "../ride/Rails";
import Riders from "../ride/Riders";
import Stables from "../ride/Stables";
import { forgetSnatch, SNATCH } from "../ride/snatch";
import { CARTS } from "../ride/steer";
import { takeFrom, tiedAt } from "../ride/tied";
import { city, getCity } from "../state/store";
import { atStart, awayFrom, ACROSS as OVER } from "../swim/place";
import { splash } from "../swim/ripples";
import { enterRace, leaveRace, raceStep, setWet, swimNow } from "../swim/state";
import { stroke } from "../swim/stroke";
import Wakes from "../swim/Wakes";
import { openStall, stallHint } from "../trade/state";
import { groundAt } from "../world/heightfield";
import Emperor from "../xeus/Emperor";
import { guide } from "../xeus/guide";
import { XEUS } from "../xeus/state";
import Citizen, { newPose } from "./Citizen";
import { bodiesNow, forgetBodies, meet, stands, TOUCH } from "./contact";
import { useGuise } from "./guise";
import { hasty, INPUT, releasePad, setTouch } from "./input";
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

/** What there is to watch: fetched on coming near it. */
const SHOWS = {
  colosseum: lazy(() => import("../arena/Arena")),
  circus: lazy(() => import("../circus/Races")),
};

/** The race over the Tiber: fetched on coming near it. */
const Course = lazy(() => import("../swim/Course"));

/** Metres per second: an easy walk, and a run. */
const WALK_SPEED = 1.4;
const RUN_SPEED = 4.6;

/** Camera distance behind the player, and how far it may zoom. */
const NEAR_ZOOM = 2.2;
const FAR_ZOOM = 16;
/** The same in the balloon: from under the bag, to all of it in view. */
const AIR_ZOOM = { near: 3, first: 38, far: 110 };
/** With this much air under it there is nothing for the balloon to touch. */
const CLEAR_AIR = 150;
/** Where the basket's underside feels for the ground. */
const FEELS = [
  [0, 0],
  [0.8, 0.8],
  [0.8, -0.8],
  [-0.8, 0.8],
  [-0.8, -0.8],
];
/** Camera pitch limits, radians above the horizontal. */
const LOW = -0.35;
const HIGH = 1.3;
/** Seated in the Colosseum: over the fighters to the box across from it. */
const ACROSS = 0.14;
/** The camera's near plane in the street; the sky view uses 5 m. */
const STREET_NEAR = 0.3;
/** The floor of a chariot, above the track. */
const CAR_FLOOR = 0.55;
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
  horse: ["KeyH"],
  steal: ["KeyG"],
  snatch: ["KeyJ"],
  strike: ["KeyX"],
  kick: ["KeyC"],
  guard: ["KeyV"],
  dodge: ["KeyZ"],
  leave: ["KeyL"],
  bag: ["KeyB"],
  guide: ["KeyQ"],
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

/** In the middle of a race or a bout: that has its own way out. */
const busyAt = (mode: Mode) => mode === "drive" || mode === "fight";

/** One of the cells. */
function lockedAt(at: { x: number; z: number }) {
  const cells = [0, 1, 2].map(cellSpot);
  return cells.some((c) => c && Math.hypot(c.x - at.x, c.z - at.z) < 1);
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
  const [show, setShow] = useState<VenueId | null>(null);
  const [course, setCourse] = useState(false);
  /** In the water, eased, for the camera; and where they last stood dry. */
  const afloat = useRef(0);
  const dry = useRef({ x: SPAWN.x, y: 0, z: SPAWN.z });
  // With a life, the body is the character's own; without, or while a new one
  // is being made, the one chosen on the front page. As text, for the server
  // sends the life again at every change, and the body is made only once.
  const mine = useLife((s) =>
    s.life && !s.creating ? JSON.stringify(s.life.character) : null,
  );
  const guise = useGuise();
  const character = useMemo<Character>(
    () => (mine ? JSON.parse(mine) : guise),
    [mine, guise],
  );
  /** Stood before the camera, while a new life is being made. */
  const posing = useRef(false);

  const figure = useRef<Group>(null);
  const pose = useRef(newPose());
  /** Seated: where, and where to stand again after. */
  const seated = useRef<{ seat: Seat; stand: [number, number, number] } | null>(
    null,
  );
  const sitPressed = useRef(false);
  const altPressed = useRef(false);
  const horsePressed = useRef(false);
  /** What is left of the step up into the saddle, or down from it. */
  /** Where their own horse is, while they drive a cart. */
  const kept = useRef<{ x: number; y: number; z: number; yaw: number } | null>(
    null,
  );
  const slide = useRef({ x: 0, z: 0 });
  /** The horse on its way to its rider: which way it comes, and how far still. */
  const coming = useRef<{ dx: number; dz: number; left: number } | null>(null);
  /** A word on why something can't be done, for a moment. */
  const word = useRef({ text: "", left: 0 });
  const sendClock = useRef(0);
  const lastSent = useRef({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, flags: 0 });
  const airborne = useRef(0);
  /** The camera shaken by a knock or a hard landing, 1..0; not for whoever
   * has asked for less motion. */
  const jolt = useRef(0);
  const calm = useRef(false);
  useEffect(() => {
    calm.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);
  const shownY = useRef(0);
  /** How the others were last told this player stands. */
  const stance = useRef<Stance>("open");

  const pressed = useRef(new Set<string>());
  const jump = useRef(false);
  /** Watching the fight from close by, and how far the camera has gone. */
  const close = useRef({ on: false, k: 0 });
  /** In the balloon: how the camera stood before, and frames since. */
  const flying = useRef<{
    distance: number;
    pitch: number;
    frames: number;
  } | null>(null);
  /** In a boat the frame before. */
  const aboard = useRef(false);
  /** The gaze that goes with a race: where it left the camera, and how long
   * since the player last looked round for themselves. */
  const gaze = useRef({ yaw: 0, idle: 9 });
  /** Camera orbit: the camera stands at this yaw from the player (0 = south). */
  const orbit = useRef({ yaw: 1.135, pitch: 0.22, distance: 6, shown: 6 });
  const motion = useRef({ vx: 0, vz: 0 });
  /** All eyes on the emperor: how far the camera has gone to him, and when
   * the player last looked about for themselves, which it leaves them to. */
  const stare = useRef({ k: 0, dragged: 0 });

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
      for (const j of jetties()) made.block(j.at, j.size);
      for (const b of trackBlocks()) made.block(b.at, b.size);
      PLAYER.standFrom = null;
      if (!PLAYER.placed) {
        // Facing down the Sacred Way, towards the Forum.
        PLAYER.yaw = -2.006;
        orbit.current.yaw = 1.135;
      } else {
        orbit.current.yaw = PLAYER.yaw + Math.PI;
        // In the museum: level, with the great screen in full view.
        if (floorHint(from.x, from.z) !== undefined) orbit.current.pitch = 0.03;
      }
      PLAYER.placed = true;
      // For tests and debugging in development: `__walk.state` is where the
      // player stands.
      if (process.env.NODE_ENV !== "production") {
        (window as unknown as { __walk: Walk }).__walk = made;
        Object.assign(window, {
          __contact: {
            bodiesNow,
            stands,
            TOUCH,
            places: lifePlaces,
            agents: allAgents,
            groundAt,
          },
          __ride: { HORSE, CART, CARTS, SNATCH },
        });
      }
      HORSE.riding = false;
      forgetSnatch();
      setWalk(made);
      city.setWalkReady(true);
    });
    return () => {
      cancelled = true;
      made?.dispose();
      forgetBodies();
      HORSE.riding = false;
      forgetSnatch();
      leaveRace();
      stopPlaying();
      dropBalloon();
      leaveHome();
      PLAYER.aloft = 0;
      setAloft(false);
      BOAT.on = false;
      BOAT.has = false;
      FLEET.delete("own");
      setAfloat(false);
      setWet(false);
      forgetCrime();
      rest();
      dropHorse("own");
      setHorseState("none");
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
      // Nobody walks off in the middle of the form for a new life.
      if (getLife().creating) {
        if (e.key === "Escape" && !getLife().account) lifeActions.create(false);
        return;
      }
      if (e.key === "Escape") {
        // The streets are the game: Esc only closes what is open on top
        // (a monument's story closes itself, see InfoPanel).
        const s = getCity();
        if (guide.get().open) return guide.ask(false);
        if (crimeNow().panel) return openPanel(null);
        if (homely().panel) return showHome(false);
        if (getLife().boxOpen) lifeActions.showBox(false);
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
      if (KEYS.steal.includes(e.code) && !e.repeat) CRIME.press = true;
      if (KEYS.snatch.includes(e.code) && !e.repeat) SNATCH.press = true;
      if (KEYS.strike.includes(e.code) && !e.repeat) HANDS.fresh = true;
      if (KEYS.kick.includes(e.code) && !e.repeat) HANDS.kick = true;
      if (KEYS.dodge.includes(e.code) && !e.repeat) HANDS.dodge = true;
      if (KEYS.leave.includes(e.code) && !e.repeat) INPUT.leave = true;
      if (KEYS.bag.includes(e.code) && !e.repeat)
        openPanel(crimeNow().panel ? null : "bag");
      if (KEYS.guide.includes(e.code) && !e.repeat)
        guide.ask(!guide.get().open);
      if (KEYS.horse.includes(e.code) && !e.repeat) horsePressed.current = true;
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
      const [least, most] = flying.current
        ? [AIR_ZOOM.near, AIR_ZOOM.far]
        : [NEAR_ZOOM, FAR_ZOOM];
      o.distance = Math.min(most, Math.max(least, o.distance * by));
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
      stare.current.dragged = performance.now();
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
    // The nearest thing to watch, kept a little longer than it is taken up.
    const near = VENUES.find(
      (v) => v.away(PLAYER.x, PLAYER.z) < (v.id === show ? 100 : 60),
    );
    if ((near?.id ?? null) !== show) setShow(near?.id ?? null);
    const dt = Math.min(delta, 0.1);
    const byRiver = awayFrom(PLAYER.x, PLAYER.z) < (course ? 420 : 340);
    if (byRiver !== course) setCourse(byRiver);

    const say = (text: string) => {
      word.current = { text, left: 2.6 };
    };
    word.current.left -= dt;
    /** The cart stays where it is, and their own horse is where it was. */
    const leaveCart = () => {
      HORSE.cart = false;
      CART.speed = 0;
      if (kept.current) Object.assign(HORSE, kept.current);
      kept.current = null;
    };
    /** Off the horse, beside it, on whichever side is clear. */
    const getDown = () => {
      if (!HORSE.riding) return;
      const at = walk.state;
      const { yaw, cart } = HORSE;
      HORSE.riding = false;
      HORSE.speed = 0;
      walk.mounted(false);
      if (cart) leaveCart();
      else Object.assign(HORSE, { x: at.x, y: at.y, z: at.z });
      if (at.swimming) {
        // It turns back for the bank without them.
        if (!cart) Object.assign(HORSE, dry.current);
        return;
      }
      // To either side; or off the tail of a cart between two walls.
      const step = cart ? 1.45 : 0.95;
      for (const [turned, by] of [
        [Math.PI / 2, step],
        [-Math.PI / 2, step],
        [Math.PI, cart ? 2.3 : 1.4],
      ]) {
        const sx = Math.sin(yaw + turned);
        const sz = Math.cos(yaw + turned);
        const far = by + 0.4;
        if (walk.clearance(at.x, at.y + 0.9, at.z, sx, 0, sz, far) < far)
          continue;
        walk.warp(at.x + sx * by, at.z + sz * by, at.y + 1.2);
        slide.current = { x: -sx * by, z: -sz * by };
        break;
      }
      motion.current.vx = 0;
      motion.current.vz = 0;
    };
    /** Something to climb onto out of the water, just ahead. */
    const landing = (
      from: { x: number; y: number; z: number },
      /** From a boat: any way round, and as far as this. */
      wide = 0,
    ) => {
      const ways = wide ? 12 : 1;
      for (let reach = 0.7; reach <= Math.max(1.2, wide); reach += 0.45)
        for (let i = 0; i < ways; i++) {
          const a = PLAYER.yaw + (i / ways) * Math.PI * 2;
          const x = from.x + Math.sin(a) * reach;
          const z = from.z + Math.cos(a) * reach;
          const y = walk.floor(x, 0, z, 2.1, 1.9);
          if (y !== null && y > 0.25) return { x, y, z };
        }
      return null;
    };
    const getUp = () => {
      const from = walk.state;
      slide.current = { x: from.x - HORSE.x, z: from.z - HORSE.z };
      coming.current = null;
      HORSE.speed = 0;
      walk.mounted(true);
      walk.warp(HORSE.x, HORSE.z, HORSE.y + 1);
      HORSE.riding = true;
      INPUT.jump = false;
      jump.current = false;
    };
    /** A horse led out of the stable, if that is where this is, facing the street. */
    const ledOut = () => {
      const { x, y, z } = walk.state;
      const place = placeAt(x, z);
      const tied = place?.kind === "stable" || place?.kind === "rail";
      const yaw = place && tied ? place.yaw + Math.PI : PLAYER.yaw;
      if (HORSE.coat) dropHorse("own");
      HORSE.coat = 0;
      Object.assign(HORSE, { x, y, z, yaw });
      // Seen from the side: behind it is the stable's roof.
      orbit.current.yaw = yaw + Math.PI + (tied ? 1.05 : 0);
    };

    // Put somewhere by the life (home at night, or a journey's end).
    const lifeTp = getLife().teleport;
    const tp = lifeTp ?? takeWarp();
    if (tp) {
      // Wherever it is, they are not in a boat or a chariot there.
      BOAT.on = false;
      if (BALLOON.on) dropBalloon();
      if (playNow().mode === "pray" || playNow().mode === "sweep")
        setMode(null);
      if (lifeTp && CAR.entry) leaveDrive();
      // A horse comes along; a cart does not.
      if (HORSE.cart) {
        HORSE.riding = false;
        walk.mounted(false);
        leaveCart();
      }
      walk.warp(tp.x, tp.z, tp.y);
      motion.current.vx = 0;
      motion.current.vz = 0;
      shownY.current = walk.state.y;
      PLAYER.yaw = tp.yaw;
      // Into a cell: seen from the street, through the bars.
      orbit.current.yaw = tp.yaw + (lockedAt(tp) ? 0 : Math.PI);
      seated.current = null;
      pose.current.sit = false;
      HORSE.yaw = tp.yaw;
      HORSE.speed = 0;
      if (lifeTp) lifeActions.teleported();
    }
    const keys = pressed.current;
    const held = (k: string[]) => k.some((c) => keys.has(c));
    const o = orbit.current;

    // Seen from the front while they choose their looks, and from behind again.
    const poses = getLife().creating;
    if (poses !== posing.current) {
      posing.current = poses;
      o.yaw = PLAYER.yaw + (poses ? 0.3 : Math.PI);
      if (!poses) {
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
      }
    }
    if (poses) {
      // On a narrow screen the form is below: the picture moves up from it.
      const { clientWidth: w, clientHeight: h } = gl.domElement;
      if (w < 640) camera.setViewOffset(w, h, 0, h * 0.27, w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }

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
    if (INPUT.horse) horsePressed.current = true;
    INPUT.horse = false;
    const fx = -Math.sin(o.yaw);
    const fz = -Math.cos(o.yaw);
    let dx = fx * ahead - fz * side;
    let dz = fz * ahead + fx * side;
    // A life sets limits: no running under a sack, or when faint.
    const lived = getLife();
    const life = lived.living ? lived.life : null;
    // Asleep in bed, or the travel panel or the map open: the body stays put.
    const low = laidLow();
    // In a cell there are a few steps to take, and nothing else to do.
    const locked = low || jailed();
    const beaten = CRIME.beaten > 0;
    // In a bout the space bar is the shield, for as long as it is held.
    const guards = held(KEYS.guard) || INPUT.guard;
    if (DUEL.fight) {
      if (jump.current) DUEL.guard = true;
      DUEL.held = guards || held(KEYS.jump);
      jump.current = false;
    }
    const playing = playNow();
    HANDS.down = held(KEYS.strike) || INPUT.hit;
    HANDS.guard = guards && !HORSE.riding;
    const nimble =
      !seated.current &&
      !lived.asleep &&
      !locked &&
      !beaten &&
      !walk.state.swimming &&
      !BOAT.on &&
      !BALLOON.on &&
      !CAR.entry &&
      !crimeNow().panel &&
      !life?.carrying &&
      !life?.basket &&
      (playing.mode === null || !!DUEL.fight);
    readHands(delta, nimble);
    if (
      lived.asleep ||
      lived.travelling ||
      playing.mode === "table" ||
      lived.boxOpen ||
      getCity().mapOpen ||
      crimeNow().panel ||
      homely().panel ||
      homely().resting ||
      low
    ) {
      dx = 0;
      dz = 0;
      jump.current = false;
    }
    const len = Math.hypot(dx, dz);
    const can = life ? limits(life) : { canRun: true, canJump: true, pace: 1 };
    if (!can.canJump) jump.current = false;
    const wet = walk.state.swimming;
    const race = swimNow().race;
    // At the rope until the word is given.
    if (race && serverNow() < race.start) {
      dx = 0;
      dz = 0;
    }
    const fast =
      (held(KEYS.run) || hasty(wet)) && can.canRun && !beaten && !DUEL.fight;
    const going = Math.hypot(dx, dz) > 0;
    const strokes = stroke(going && wet, fast, dt);
    // Behind a guard, or drawing back for a blow, one only steps.
    const braced = HANDS.up || HANDS.held > 0.1;
    // Wading is slower the deeper it gets.
    const wade = 1 - 0.55 * Math.min(1, Math.max(0, -walk.state.y / 0.9));
    const speed = !going
      ? 0
      : wet
        ? strokes
        : DUEL.fight
          ? braced
            ? 1.7
            : 2.3
          : braced
            ? 1.1
            : (fast ? RUN_SPEED : WALK_SPEED) * can.pace * wade;
    if (len > 0) {
      dx /= len;
      dz /= len;
    }
    const m = motion.current;
    const p = pose.current;
    // Springing aside: the way they are going, or straight back.
    if (
      HANDS.dodge &&
      nimble &&
      !HORSE.riding &&
      walk.state.grounded &&
      Date.now() - HANDS.dodgedAt > DODGE_GAP_S * 1000
    ) {
      HANDS.dodgedAt = Date.now();
      HANDS.dx = len > 0 ? dx : -Math.sin(PLAYER.yaw);
      HANDS.dz = len > 0 ? dz : -Math.cos(PLAYER.yaw);
      HANDS.held = -1;
      lifeActions.stance("dodge");
      stance.current = "open";
    }
    HANDS.dodge = false;
    const sprung = (Date.now() - HANDS.dodgedAt) / (DODGE_S * 1000);
    const stands0: Stance = HANDS.up ? "guard" : "open";
    if (stands0 !== stance.current && !DUEL.fight) {
      stance.current = stands0;
      lifeActions.stance(stands0);
    }
    const moving = ahead !== 0 || side !== 0 || jump.current;
    // Out of hiding on any step, or a second press.
    if (CRIME.hiding && (moving || sitPressed.current)) {
      CRIME.hiding = false;
      sitPressed.current = false;
    }
    if (locked) {
      sitPressed.current = false;
      altPressed.current = false;
      horsePressed.current = false;
    }
    // Nor on the sand, or behind four others: it would carry them off.
    if (BALLOON.on || DUEL.fight || CAR.entry) horsePressed.current = false;
    // Out of a show from wherever they are in it, seated or not.
    const at0 = venueIn(PLAYER.x, PLAYER.z);
    if (INPUT.leave && at0 && !busyAt(playing.mode) && !locked && !BALLOON.on) {
      const at = at0.out();
      seated.current = null;
      p.sit = false;
      slide.current = { x: 0, z: 0 };
      walk.warp(at.x, at.z);
      shownY.current = walk.state.y;
      // Looking away from it, down the street.
      PLAYER.yaw = at.yaw + Math.PI;
      o.yaw = at.yaw;
      o.pitch = 0.22;
      m.vx = 0;
      m.vz = 0;
      sitPressed.current = false;
      altPressed.current = false;
    }
    INPUT.leave = false;

    // The horse: hired in a life until nightfall, or lent to a visitor.
    const free = !life || canRide(life);
    const indoors = (x: number, z: number) =>
      !!venueIn(x, z) || floorHint(x, z) !== undefined;
    if (life ? !life.horse || HORSE.lent : !HORSE.lent) {
      if (HORSE.has) {
        getDown();
        HORSE.has = false;
        coming.current = null;
        dropHorse("own");
      }
      HORSE.lent = false;
    }
    if (life?.horse && !HORSE.has && !SNATCH.busy && !SNATCH.mount) {
      // Just hired, or back in the city with it: straight into the saddle.
      HORSE.has = true;
      const { x, z } = walk.state;
      ledOut();
      if (free && !indoors(x, z) && !seated.current) getUp();
    }
    // Up on what they have just taken.
    const taken = SNATCH.mount;
    SNATCH.mount = null;
    if (taken && !HORSE.riding && !locked && !beaten && free && !wet) {
      const { x, y, z, yaw, coat, cart } = taken;
      if (cart !== null) {
        kept.current = HORSE.has
          ? { x: HORSE.x, y: HORSE.y, z: HORSE.z, yaw: HORSE.yaw }
          : null;
        CART.i = cart;
        HORSE.cart = true;
        // Seen from behind, or going forward would be turning it round.
        orbit.current.yaw = yaw + Math.PI;
      } else {
        // Any they had before is left for this one.
        if (HORSE.has) dropHorse("own");
        HORSE.has = true;
        HORSE.lent = !life;
        HORSE.coat = coat;
      }
      Object.assign(HORSE, { x, y, z, yaw });
      getUp();
    }
    // The city's carts have been given out anew.
    if (HORSE.cart && CART.i < 0) getDown();
    if (HORSE.cart && horsePressed.current) {
      getDown();
      horsePressed.current = false;
    }
    // Hands full, knocked down, or led under a roof: on foot from here.
    if (
      HORSE.riding &&
      (locked || beaten || !free || indoors(walk.state.x, walk.state.z))
    )
      getDown();
    if (HORSE.has) {
      const { x, y, z } = walk.state;
      const inside = !!seated.current || indoors(x, z);
      const near = withinReach(x, z);
      setHorseState(
        HORSE.riding ? "riding" : inside ? "indoors" : near ? "near" : "away",
      );
      if (horsePressed.current && !inside && !lived.asleep) {
        if (wet) say("A horse won't come into the river");
        else if (HORSE.riding) getDown();
        else if (!free) say("Not with your hands full");
        else if (near && !coming.current) getUp();
        else if (!near) {
          // It comes from where there is most room.
          let best = 0;
          let way = 0;
          for (let i = 0; i < 16; i++) {
            const a = PLAYER.yaw + (i / 16) * Math.PI * 2;
            const far = walk.clearance(
              x,
              y + 1.1,
              z,
              Math.sin(a),
              0,
              Math.cos(a),
              18,
            );
            if (far > best + 0.5) {
              best = far;
              way = a;
            }
          }
          if (best < 4.2) say("There is no room for a horse here");
          else {
            const from = best - 1.8;
            coming.current = {
              dx: Math.sin(way),
              dz: Math.cos(way),
              left: from - 2.2,
            };
            Object.assign(HORSE, {
              x: x + Math.sin(way) * from,
              z: z + Math.cos(way) * from,
              y,
              yaw: way + Math.PI,
            });
          }
        }
      }
      const c = coming.current;
      if (c) {
        HORSE.speed = Math.min(5, 0.6 + c.left * 1.6);
        const by = Math.min(c.left, HORSE.speed * dt);
        c.left -= by;
        HORSE.x -= c.dx * by;
        HORSE.z -= c.dz * by;
        HORSE.y =
          walk.floor(HORSE.x, HORSE.y, HORSE.z, 1.5, 4) ??
          groundAt(HORSE.x, HORSE.z);
        if (c.left < 0.01) {
          HORSE.speed = 0;
          coming.current = null;
        }
      }
    } else setHorseState(HORSE.riding ? "riding" : "none");
    horsePressed.current = false;

    // Seated: any move gets up again, once the body has finished sitting.
    if (seated.current) {
      const inside = venueIn(seated.current.seat.x, seated.current.seat.z);
      // At a show E is the way out; anywhere else it only gets them up.
      if (inside && sitPressed.current) {
        INPUT.leave = true;
        sitPressed.current = false;
      }
      if ((moving || sitPressed.current) && !p.busy) p.sit = false;
      if (altPressed.current && inside && p.sit) {
        close.current.on = !close.current.on;
        // At the Colosseum, with the emperor's box behind the fighters.
        if (inside.id === "colosseum") {
          o.yaw = seated.current.seat.yaw + Math.PI;
          o.pitch = close.current.on ? 0.03 : ACROSS;
        }
      }
      city.setWalkHint(
        inside ? "E · Leave the show" : "Move to stand up",
        inside && FIGHT.on
          ? close.current.on
            ? "R · Back to your seat"
            : "R · Watch from close by"
          : undefined,
      );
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
    if (!BOAT.on) aboard.current = false;
    // Out of the balloon: the camera comes back to where it was.
    if (!BALLOON.on && flying.current) {
      o.distance = flying.current.distance;
      o.pitch = flying.current.pitch;
      flying.current = null;
      camera.near = STREET_NEAR;
      camera.updateProjectionMatrix();
    }
    if (
      BALLOON.has &&
      !BALLOON.on &&
      Math.hypot(BALLOON.x - s.x, BALLOON.z - s.z) > 90
    )
      dropBalloon();
    if (life && BOAT.has && !life.boat) {
      // Nightfall: the boatman has it back.
      BOAT.has = false;
      BOAT.on = false;
    }
    if ((DUEL.fight || CAR.entry) && HORSE.riding) getDown();
    if (!seated.current) {
      if (CAR.entry) {
        const { race, t, mine } = raceOn();
        const d = CAR.d;
        drive(
          d,
          {
            steer: Math.max(-1, Math.min(1, side)),
            whip: held(KEYS.run) || INPUT.run,
            hold: ahead < -0.4,
          },
          race,
          mine ?? 0,
          t,
          dt,
        );
        const at = driveAt(d);
        const [x, z] = circusToWorld(at.x, at.z);
        walk.carry(x, CIRCUS_AT.y + TRACK_Y + CAR_FLOOR, z, d.v);
        m.vx = 0;
        m.vz = 0;
        PLAYER.yaw = at.yaw - CIRCUS_AT.rot;
        const look = gaze.current;
        look.idle = look.yaw === o.yaw ? look.idle + dt : 0;
        if (look.idle > 0.8 || t < 9)
          o.yaw +=
            turn(o.yaw, PLAYER.yaw + Math.PI) * (1 - Math.exp(-dt * 3.2));
        look.yaw = o.yaw;
        driveStep(at.x, at.z);
        if (driveDone()) leaveDrive();
      } else if (BALLOON.on) {
        const b = BALLOON;
        if (!flying.current) {
          flying.current = { distance: o.distance, pitch: o.pitch, frames: 0 };
          o.distance = AIR_ZOOM.first;
          o.pitch = 0.16;
        }
        const high = b.y - groundAt(b.x, b.z) > CLEAR_AIR;
        // Not in the first moment, while the one tied down is taken away.
        if (++flying.current.frames > 4)
          fly(
            len > 0 ? { dx, dz } : null,
            Math.max(
              -1,
              Math.min(
                1,
                INPUT.lift + Number(held(KEYS.jump)) - Number(held(KEYS.run)),
              ),
            ),
            {
              floor: (x, y, z) => {
                let top = Math.max(0, groundAt(x, z));
                if (high) return top;
                const down = y - top + 4;
                for (const [fx, fz] of FEELS)
                  top = Math.max(
                    top,
                    walk.floor(x + fx, y, z + fz, 0.9, down) ?? top,
                  );
                return top;
              },
              clear: (y, ux, uz, far) =>
                high ? far : walk.clearance(b.x, y, b.z, ux, 0, uz, far),
            },
            dt,
          );
        walk.carry(b.x, b.y + DECK, b.z, Math.hypot(b.vx, b.vz), high);
        m.vx = 0;
        m.vz = 0;
        if (len > 0)
          PLAYER.yaw +=
            turn(PLAYER.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 3));
      } else if (BOAT.on) {
        scull(
          len > 0
            ? { yaw: Math.atan2(dx, dz), hard: held(KEYS.run) || hasty(true) }
            : null,
          (x, z) =>
            BARGES.every((b) => {
              const bx = x - b.x;
              const bz = z - b.z;
              const s = Math.sin(b.yaw);
              const c = Math.cos(b.yaw);
              return (
                Math.abs(bx * c - bz * s) > 3.3 ||
                Math.abs(bx * s + bz * c) > 10.6
              );
            }) &&
            // Other players' boats, unless already up against them.
            [...FLEET].every(([id, b]) => {
              if (id === "own") return true;
              const d = Math.hypot(x - b.x, z - b.z);
              return d > 2.6 || d >= Math.hypot(BOAT.x - b.x, BOAT.z - b.z);
            }) &&
            // The piers of the bridges.
            walk.clearance(
              x,
              0.7,
              z,
              Math.sin(BOAT.yaw),
              0,
              Math.cos(BOAT.yaw),
              0.6,
            ) >= 0.6,
          dt,
        );
        const sy = Math.sin(BOAT.yaw);
        const cy = Math.cos(BOAT.yaw);
        walk.carry(BOAT.x - sy * AFT, STANDS, BOAT.z - cy * AFT, BOAT.speed);
        m.vx = 0;
        m.vz = 0;
        PLAYER.yaw = BOAT.yaw;
        // Just aboard: look the way it points.
        if (!aboard.current) o.yaw = BOAT.yaw + Math.PI;
        aboard.current = true;
        const look = gaze.current;
        look.idle = look.yaw === o.yaw ? look.idle + dt : 0;
        if (look.idle > 1.5 && BOAT.speed > 0.6) {
          const off = turn(o.yaw, BOAT.yaw + Math.PI);
          o.yaw +=
            off * (0.5 + 0.5 * Math.cos(off)) * (1 - Math.exp(-dt * 0.9));
        }
        look.yaw = o.yaw;
      } else if (HORSE.riding) {
        const hx = Math.sin(HORSE.yaw);
        const hz = Math.cos(HORSE.yaw);
        const want =
          len > 0
            ? {
                yaw: Math.atan2(dx, dz),
                push: len,
                run: held(KEYS.run) || hasty(),
              }
            : null;
        if (HORSE.cart) {
          /** What is clear from its middle that way, at both its sides. */
          const clear = (yaw: number, far: number) => {
            const ux = Math.sin(yaw);
            const uz = Math.cos(yaw);
            return Math.min(
              ...[-0.75, 0.75].map((k) =>
                walk.way(s.x + uz * k, s.y, s.z - ux * k, ux, uz, far, 0),
              ),
            );
          };
          let fore = clear(HORSE.yaw, LONG.fore + cartLook()) - LONG.fore;
          // Nor down a bank, up a stair, or into the river.
          const nose = LONG.fore + 0.4;
          const y = walk.floor(s.x + hx * nose, s.y, s.z + hz * nose, 2, 3);
          if (y === null || Math.abs(y - s.y) > 1.5 || y < 0.25) fore = 0;
          reinCart(
            want,
            { fore, aft: clear(HORSE.yaw + Math.PI, 2) - LONG.aft },
            (yaw) => clear(yaw, LONG.fore) >= LONG.fore - 0.05,
            dt,
          );
        } else
          rein(
            want,
            walk.way(s.x, s.y, s.z, hx, hz, lookAhead(), HORSE.speed),
            dt,
          );
        m.vx = Math.sin(HORSE.yaw) * HORSE.speed;
        m.vz = Math.cos(HORSE.yaw) * HORSE.speed;
        const by = meet(
          {
            ...s,
            yaw: HORSE.yaw,
            riding: true,
            cart: HORSE.cart,
            still: false,
            own: HORSE.cart ? `cart${CART.i}` : "own",
          },
          m.vx,
          m.vz,
          dt,
        );
        // Over someone, and it breaks its stride; or up against a cart.
        if (by.down) HORSE.speed *= 0.8;
        if (by.hit > 3)
          jolt.current = Math.max(jolt.current, Math.min(1, by.hit / 10));
        walk.move({ vx: by.vx, vz: by.vz, jump: jump.current }, dt);
        HANDS.px = 0;
        HANDS.pz = 0;
        if (s.swimming) getDown();
        // Held up by a wall it brushes: it does not gallop on the spot.
        if (s.speed < HORSE.speed * 0.6)
          HORSE.speed = Math.max(s.speed, HORSE.speed - 25 * dt);
        PLAYER.yaw = HORSE.yaw;
        // The camera comes round behind, unless the player is looking about.
        const look2 = gaze.current;
        look2.idle = look2.yaw === o.yaw ? look2.idle + dt : 0;
        if (look2.idle > 1.2 && HORSE.speed > (HORSE.cart ? 0.4 : 0.8)) {
          const off = turn(o.yaw, HORSE.yaw + Math.PI);
          o.yaw +=
            off * (0.5 + 0.5 * Math.cos(off)) * (1 - Math.exp(-dt * 1.5));
        }
        look2.yaw = o.yaw;
      } else {
        const ease = 1 - Math.exp(-dt * (wet ? 3 : 10));
        m.vx += (dx * speed - m.vx) * ease;
        m.vz += (dz * speed - m.vz) * ease;
        // Driven back by a blow, or out of the way of one.
        m.vx += HANDS.px;
        m.vz += HANDS.pz;
        HANDS.px = 0;
        HANDS.pz = 0;
        if (sprung < 1) {
          m.vx = HANDS.dx * SPRING * (1 - 0.55 * sprung);
          m.vz = HANDS.dz * SPRING * (1 - 0.55 * sprung);
        }
        const fell = s.vy;
        if (DUEL.fight && DUEL.ring) {
          const foe = RING[DUEL.ring].toWorld(DUEL.foe.x, DUEL.foe.z);
          stands("duel", foe.x, s.y, foe.z, { pushes: false });
        }
        // Round whoever is in the way; and pushed by them, if just standing.
        const by = meet(
          {
            ...s,
            yaw: PLAYER.yaw,
            riding: false,
            still:
              locked || lived.asleep || playing.mode !== null || !!DUEL.fight,
          },
          m.vx,
          m.vz,
          dt,
        );
        walk.move(
          {
            vx: by.vx,
            vz: by.vz,
            jump: jump.current,
            swim: !life?.carrying && !life?.basket,
          },
          dt,
        );
        if (s.swimming && !wet && fell < -2.5) splash(s.x, s.z);
        // Bumping into someone takes the pace off; so does landing hard.
        if (by.hit > 0) {
          const k = by.hit > 3 ? 0.35 : 0.6;
          m.vx *= k;
          m.vz *= k;
          if (by.hit > 3) jolt.current = Math.max(jolt.current, 0.45);
        }
        if (s.grounded && !s.swimming && fell < -6.5) {
          m.vx *= 0.2;
          m.vz *= 0.2;
          jolt.current = Math.min(1, -fell / 14);
        }

        // Face the other man; or the water; or the way we're going.
        if (DUEL.fight && DUEL.ring) {
          duelStep(s.x, s.z, dt);
          const him = RING[DUEL.ring].toWorld(DUEL.foe.x, DUEL.foe.z);
          const to = Math.atan2(him.x - s.x, him.z - s.z);
          PLAYER.yaw += turn(PLAYER.yaw, to) * (1 - Math.exp(-dt * 10));
          const look = gaze.current;
          look.idle = look.yaw === o.yaw ? look.idle + dt : 0;
          if (look.idle > 0.7)
            // From a little to the side, so as to see past one's own back.
            o.yaw +=
              turn(o.yaw, to + Math.PI + (camera.aspect < 1 ? 0.32 : 0.6)) *
              (1 - Math.exp(-dt * 3));
          look.yaw = o.yaw;
          fightOn(s.x, s.z);
        } else if (playing.mode === "pray" && DOING.faith) {
          PLAYER.yaw +=
            turn(PLAYER.yaw, prayerYaw(DOING.faith)) * (1 - Math.exp(-dt * 6));
        } else if (playing.mode === "sweep") {
          const [dustX, dustZ] = DUST[DOING.patch] ?? DUST[0];
          const at = inRoom(dustX, dustZ);
          if (Math.hypot(at.x - s.x, at.z - s.z) > 0.35)
            PLAYER.yaw +=
              turn(PLAYER.yaw, Math.atan2(at.x - s.x, at.z - s.z)) *
              (1 - Math.exp(-dt * 8));
        } else if (playing.mode === "line") {
          PLAYER.yaw += turn(PLAYER.yaw, LINE.yaw) * (1 - Math.exp(-dt * 8));
        } else if (
          Math.hypot(m.vx, m.vz) > 0.2 &&
          // Eyes on whoever they are fighting.
          sprung >= 1 &&
          !HANDS.up &&
          Date.now() - HANDS.at > 380
        ) {
          const want = Math.atan2(m.vx, m.vz);
          PLAYER.yaw +=
            turn(PLAYER.yaw, want) * (1 - Math.exp(-dt * (wet ? 5 : 12)));
        }
      }
      if (s.grounded && !s.swimming && s.y > 0)
        dry.current = { x: s.x, y: s.y, z: s.z };
      raceStep(s.x, s.z);
      lineStep(s.x, s.z);
      homeStep(dt, moving);
      // Round the far rope the camera comes too, so forward is home.
      const back = swimNow().race?.turned ?? 0;
      if (back && serverNow() - back < 1600)
        o.yaw += turn(o.yaw, OVER) * (1 - Math.exp(-dt * 4));

      // Something to do here, in a life: E does it. Else a row of seats
      // underfoot: offer it, and sit on E.
      const c = getCity();
      const busy = playing.mode !== null || BOAT.on || BALLOON.on;
      const doing = busy
        ? null
        : interactionAt(s.x, s.z, c.hour, c.economy.index.wheat);
      // In the museum: an exhibit to go out to, a placement to look into.
      const museum =
        doing || busy ? null : (museumAt(s.x, s.z) ?? bannerAt(s.x, s.z));
      // On the Forum: the notice board, with the day's prices and news.
      const notices = !doing && !museum && !busy && atNoticeBoard(s.x, s.z);
      const riding = HORSE.riding;
      // Without a life there is no purse: the stables lend a visitor one.
      const lend =
        !life &&
        !busy &&
        !riding &&
        !HORSE.has &&
        placeAt(s.x, s.z)?.kind === "stable";
      const saddleUp =
        HORSE.has &&
        !riding &&
        !coming.current &&
        !doing?.action &&
        !busy &&
        free &&
        // The trainer first: H gets on it all the same.
        !RING.school.on(s.x, s.z) &&
        withinReach(s.x, s.z) &&
        !indoors(s.x, s.z);
      // A doorway, a stall: somewhere to lie low, if no one is looking.
      const wanted = heatNow() > 0;
      const spot = busy ? null : placeAt(s.x, s.z);
      const shop =
        !riding &&
        !busy &&
        // With the watch about, a stall is somewhere to hide.
        (spot?.kind === "shop" || (spot?.kind === "stall" && !wanted));
      const cover = wanted ? spot : null;
      const hide =
        !!cover &&
        cover.kind !== "watch" &&
        cover.kind !== "shop" &&
        cover.kind !== "rail" &&
        cover.kind !== "barges" &&
        cover.kind !== "measurers" &&
        cover.kind !== "boats" &&
        cover.kind !== "fishing" &&
        !riding &&
        !CRIME.hiding &&
        Date.now() - CRIME.seenAt > 900;
      const rail =
        spot?.kind === "rail" && !HORSE.has && tiedAt(spot.id) > 0
          ? spot.id
          : null;
      const nick = !life && !riding && !HORSE.has && (lend || !!rail);
      const seat =
        !doing && !museum && !notices && !riding && !busy && s.grounded
          ? seatAt(s.x, s.y, s.z)
          : null;
      // Something to play at; and a boat to get into, or out of.
      const ashore = BOAT.on ? landing(s, 5.2) : null;
      const boat: Doing | null = BOAT.on
        ? {
            ...(ashore && {
              hint: "E · Step ashore",
              run: () => {
                BOAT.on = false;
                BOAT.speed = 0;
                walk.warp(ashore.x, ashore.z, ashore.y + 0.6);
                slide.current = { x: s.x - ashore.x, z: s.z - ashore.z };
              },
            }),
            alt: "R · Dive in",
            altRun: () => {
              BOAT.on = false;
              BOAT.speed = 0;
              const a = BOAT.yaw + Math.PI / 2;
              walk.warp(
                BOAT.x + Math.sin(a) * 1.8,
                BOAT.z + Math.cos(a) * 1.8,
                0.5,
              );
              splash(walk.state.x, walk.state.z);
            },
          }
        : !race && !riding && !life?.carrying && !life?.basket && boatNear()
          ? {
              hint: "E · Get into your boat",
              run: () => {
                BOAT.on = true;
              },
            }
          : null;
      // In the balloon: out of it only once it stands on something dry.
      const landed = BALLOON.on && BALLOON.height < 0.5 && BALLOON.y > 0.25;
      const air: Doing | null = BALLOON.on
        ? {
            ...(landed && {
              hint: "E · Step out",
              run: () => {
                const b = BALLOON;
                for (let i = 0; i < 12; i++) {
                  const a = PLAYER.yaw + (i / 12) * Math.PI * 2;
                  const [ux, uz] = [Math.sin(a), Math.cos(a)];
                  if (walk.clearance(b.x, b.y + 1.2, b.z, ux, 0, uz, 2.6) < 2.6)
                    continue;
                  const [x, z] = [b.x + ux * 2.1, b.z + uz * 2.1];
                  const y = walk.floor(x, b.y, z, 1.1, 2.4);
                  if (y === null || y < 0.25) continue;
                  void climbOut(() => {
                    walk.warp(x, z, y + 0.6);
                    slide.current = { x: b.x - x, z: b.z - z };
                  });
                  return;
                }
                say("There is no room to step out here");
              },
            }),
            alt: "R · Fly back to the museum",
            altRun: () => void flyBack(),
          }
        : null;
      const fun =
        air ??
        boat ??
        (shop ||
        doing ||
        museum ||
        notices ||
        riding ||
        race ||
        hide ||
        CRIME.hiding
          ? null
          : doingAt(s, spot, life));
      const swimmers =
        !doing && !riding && !seat && !busy && !fun?.hint && atStart(s.x, s.z);
      // In the water: a quay or a jetty in reach, to climb out on.
      const edge = s.swimming && !race && !fun?.hint ? landing(s) : null;
      // Anywhere else at the Colosseum or the Circus: be shown to a seat.
      const venue =
        doing || museum || notices || busy ? null : venueBy(s.x, s.z);
      const usher = seat ? null : venue;
      // Fighting is offered on R there; L leaves either way (Hints.tsx).
      const leave = venue?.inside(s.x, s.z) && !fun?.alt;
      // In at the school's gate on a horse: down, and to it.
      const school = riding && RING.school.on(s.x, s.z, 1);
      city.setWalkHint(
        locked || beaten
          ? null
          : word.current.left > 0
            ? word.current.text
            : shop
              ? spot?.stall
                ? stallHint(spot.id)
                : "E · See the armourer"
              : CRIME.hiding
                ? "Hiding: move to come out"
                : hide
                  ? "E · Hide here"
                  : (riding && doing?.action) || school
                    ? school
                      ? "E · Get down and practise"
                      : HORSE.cart
                        ? "E · Get down from the cart"
                        : "E · Get down from your horse"
                    : lend
                      ? "E · Borrow a horse"
                      : nick
                        ? "Someone's horse, tied up"
                        : saddleUp
                          ? "E · Get on your horse"
                          : doing
                            ? doing.hint
                            : museum
                              ? museum.hint
                              : notices
                                ? "E · Read the notices"
                                : fun?.hint
                                  ? fun.hint
                                  : seat
                                    ? "E · Take a seat"
                                    : usher
                                      ? "E · Take a seat"
                                      : edge
                                        ? "E · Climb out"
                                        : swimmers && !race
                                          ? "E · Swim in the race"
                                          : null,
        (riding || CRIME.hiding
          ? undefined
          : nick
            ? "R · Steal a horse"
            : (doing?.alt?.hint ?? fun?.alt)) ??
          (leave
            ? "R · Go back outside"
            : race
              ? "R · Leave the race"
              : undefined),
      );
      if (fun?.run && sitPressed.current && !locked) fun.run();
      else if (fun?.altRun && altPressed.current && !nick) fun.altRun();
      else if (race && altPressed.current) leaveRace();
      else if (edge && sitPressed.current) {
        slide.current = { x: s.x - edge.x, z: s.z - edge.z };
        walk.warp(edge.x, edge.z, edge.y + 0.6);
        m.vx = 0;
        m.vz = 0;
      } else if (shop && spot && sitPressed.current) {
        if (spot.stall) openStall(spot.id);
        else openPanel("shop");
      } else if (CRIME.hiding) {
        // Nothing else to do in there.
      } else if (hide && sitPressed.current) {
        CRIME.hiding = true;
        m.vx = 0;
        m.vz = 0;
      } else if (nick && altPressed.current) {
        if (rail) takeFrom(rail);
        ledOut();
        HORSE.has = true;
        HORSE.lent = true;
        CRIME.at = Date.now();
        wrong(HEAT.horse);
        note("Stop, thief! That's my horse!");
        getUp();
      } else if (school && sitPressed.current) {
        getDown();
        // Once the server has heard that they are down.
        setTimeout(() => void startFight("school"), 1200 / MOVE_RATE);
      } else if (riding && doing?.action && sitPressed.current) {
        getDown();
      } else if (lend && sitPressed.current) {
        ledOut();
        HORSE.has = true;
        HORSE.lent = true;
        getUp();
      } else if (saddleUp && sitPressed.current) {
        getUp();
      } else if (!riding && doing?.alt?.box && altPressed.current) {
        lifeActions.showBox(true);
      } else if (!riding && doing?.alt?.action && altPressed.current) {
        const theft = doing.alt.action.type === "stealHorse";
        if (theft) CRIME.at = Date.now();
        lifeActions.act(doing.alt.action).then((ok) => {
          if (ok && theft && rail) takeFrom(rail);
        });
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
      } else if (usher && sitPressed.current) {
        getDown();
        slide.current = { x: 0, z: 0 };
        const place = usher.seat(Math.random());
        const [x, y, z] = place.stand;
        walk.warp(x, z, y + 1);
        seated.current = place;
        p.sit = true;
        m.vx = 0;
        m.vz = 0;
        shownY.current = place.seat.y;
        PLAYER.yaw = place.seat.yaw;
        o.yaw = place.seat.yaw + Math.PI;
        o.pitch = usher.id === "colosseum" ? ACROSS : 0.19;
      } else if (swimmers && !race && sitPressed.current) {
        enterRace();
        o.pitch = 0.24;
        o.distance = Math.max(o.distance, 7);
      } else if (leave && altPressed.current) {
        INPUT.leave = true;
      }
    }
    jump.current = false;
    sitPressed.current = false;
    altPressed.current = false;

    // Off the ground for more than a moment: a jump or a fall.
    airborne.current = s.grounded ? 0 : airborne.current + dt;
    setWet(s.swimming);
    p.swim = s.swimming && !seated.current;
    p.airborne = airborne.current > 0.12 && !s.swimming;
    p.speed = seated.current || HORSE.riding ? 0 : s.speed;
    p.strike = CRIME.struckAt;
    p.move = HANDS.last;
    p.run = HANDS.run;
    p.block = HANDS.up;
    p.wind = Math.min(1, Math.max(0, HANDS.held / HOLD_S));
    p.dodge =
      sprung < 1
        ? {
            t: sprung,
            x:
              HANDS.dx * Math.cos(PLAYER.yaw) - HANDS.dz * Math.sin(PLAYER.yaw),
            z:
              HANDS.dx * Math.sin(PLAYER.yaw) + HANDS.dz * Math.cos(PLAYER.yaw),
          }
        : null;
    p.weapon = kitNow().weapon;
    setAfloat(BOAT.on);
    if (BOAT.has)
      FLEET.set("own", {
        x: BOAT.x,
        z: BOAT.z,
        yaw: BOAT.yaw,
        speed: BOAT.speed,
        oar: BOAT.on ? BOAT.oar : null,
      });
    else FLEET.delete("own");
    p.oar = BOAT.on
      ? { round: BOAT.oar, go: Math.min(1, BOAT.speed / 3) }
      : null;
    p.drive = CAR.entry
      ? { lean: 0.012 * CAR.d.v, side: 0.02 * CAR.d.across }
      : null;
    if (BOAT.on || CAR.entry || BALLOON.on) p.speed = 0;
    p.pray =
      playing.mode === "pray" && DOING.faith
        ? { faith: DOING.faith, t: DOING.t }
        : null;
    p.sweep = playing.mode === "sweep" ? DOING.t : null;
    setAloft(BALLOON.on);
    PLAYER.aloft = BALLOON.on
      ? Math.max(0.01, BALLOON.y - groundAt(BALLOON.x, BALLOON.z))
      : 0;
    if (BALLOON.has)
      SKY.set("own", {
        x: BALLOON.x,
        y: BALLOON.y,
        z: BALLOON.z,
        yaw: BALLOON.yaw,
        burn: BALLOON.on ? BALLOON.burn : 0.1,
      });
    p.rod = playing.mode === "line" ? Number(playing.bite) : null;
    p.shield = DUEL.fight ? shieldNow() : null;
    if (DUEL.fight) {
      p.weapon = "sword";
      if (DUEL.struckAt) p.strike = DUEL.struckAt;
      p.move = DUEL.move;
      p.run = DUEL.log.length % 3;
      p.block = false;
    }
    // In their own bed, or on the straw.
    const abed =
      (lived.asleep || homely().resting) && inHome(s.x, s.z)
        ? inRoom(LYING.x, LYING.z)
        : null;
    p.fallen = low || !!abed || (beaten && s.speed < 0.3 && !s.swimming);
    p.load = !!life?.carrying;
    p.basket = !!life?.basket;

    const sitting = seated.current?.seat;
    if (sitting) {
      PLAYER.yaw += turn(PLAYER.yaw, sitting.yaw) * (1 - Math.exp(-dt * 12));
    }
    const step = slide.current;
    const fade = Math.exp(-dt * 9);
    step.x *= fade;
    step.z *= fade;
    if (abed) PLAYER.yaw = toYaw(1, 0);
    const fx0 = sitting ? sitting.x : abed ? abed.x : s.x + step.x;
    const fz0 = sitting ? sitting.z : abed ? abed.z : s.z + step.z;
    // Ease the body (and the camera) over each step's rise, rather than
    // popping up a stair a step at a time.
    const fy = sitting
      ? sitting.y
      : abed
        ? vicusGround() + HOME.floor + (owns(homeNow(), "bed") ? 0.36 : 0.07)
        : s.y;
    const lag = fy - shownY.current;
    shownY.current =
      Math.abs(lag) > 0.6
        ? fy
        : shownY.current + lag * (1 - Math.exp(-dt * 16));
    const fy0 = shownY.current;
    PLAYER.x = fx0;
    PLAYER.y = fy0;
    PLAYER.z = fz0;
    // The horse, under its rider or where it was left.
    let rise = 0;
    if (HORSE.riding)
      Object.assign(HORSE, { x: s.x, y: fy0, z: s.z, yaw: PLAYER.yaw });
    if (HORSE.cart)
      Object.assign(CART, {
        x: s.x,
        y: fy0,
        z: s.z,
        yaw: HORSE.yaw,
        speed: HORSE.speed,
      });
    // Their own, left somewhere while they drive a cart.
    const own = HORSE.cart ? { ...HORSE, ...kept.current, speed: 0 } : HORSE;
    // One left at the door of a show is led off, not left among the fighters.
    if (
      HORSE.has &&
      !HORSE.riding &&
      (indoors(own.x, own.z) ||
        // Nor in the middle of a bout.
        (!!DUEL.ring && RING[DUEL.ring].on(HORSE.x, HORSE.z)))
    )
      dropHorse("own");
    else if (HORSE.has) {
      const up = HORSE.riding && !HORSE.cart;
      const horse = herd().put(
        "own",
        up ? { ...HORSE, speed: s.speed } : own,
        HORSE.coat,
        dt,
      );
      rise = horse.rise;
      p.tilt = horse.tilt;
    }
    const up = 1 - Math.exp(-dt * 11);
    p.ride += (Number(HORSE.riding) - p.ride) * up;
    if (p.ride < 0.004) p.ride = 0;
    p.lift = p.ride * (SADDLE + (HORSE.riding ? rise : 0));
    if (HORSE.cart) {
      // On its front board, over the oxen's tails.
      p.tilt = 0;
      p.lift = p.ride * Math.max(0, Math.min(1.2, CART.seat - fy0 + 0.36));
    }
    const board = HORSE.cart ? BOARD * p.ride : 0;
    p.gallop =
      HORSE.riding && !HORSE.cart
        ? Math.max(0, Math.min(1, (s.speed - 5) / 4))
        : 0;
    const g = figure.current;
    if (g) {
      g.visible = !CRIME.hiding;
      g.position.set(
        fx0 + Math.sin(PLAYER.yaw) * board,
        fy0,
        fz0 + Math.cos(PLAYER.yaw) * board,
      );
      g.rotation.y = PLAYER.yaw;
    }

    // The camera, behind and above, pulled in front of any wall between.
    // Or, from a seat at a show, round what is on.
    const by = close.current;
    if (!sitting || !p.sit || !FIGHT.on) by.on = false;
    by.k = !sitting
      ? 0
      : Math.min(1, Math.max(0, by.k + (by.on ? dt : -dt) / 0.9));
    const away = by.k * by.k * (3 - 2 * by.k);
    afloat.current +=
      (Number(!!p.swim) - afloat.current) * (1 - Math.exp(-dt * 4));
    const hy0 =
      fy0 +
      (sitting ? SEATED_HEAD : HEAD + SADDLE * p.ride) +
      0.3 * afloat.current +
      // Standing back from the balloon, to look at all of it.
      (flying.current ? 7 * Math.min(1, Math.max(0, (o.shown - 6) / 26)) : 0);
    // Further back the faster the horse goes: it is felt.
    const rush = HORSE.riding
      ? Math.min(2.4, Math.max(0, HORSE.speed - 7) * 0.2)
      : 0;
    const back = o.distance + (1.6 + rush + (HORSE.cart ? 2.6 : 0)) * p.ride;
    const hx = fx0 + (FIGHT.x - fx0) * away;
    const hy = hy0 + (FIGHT.y + 1.1 - hy0) * away;
    const hz = fz0 + (FIGHT.z - fz0) * away;
    if (sitting && FIGHT.on && FIGHT.roams) {
      const look = gaze.current;
      look.idle = look.yaw === o.yaw ? look.idle + dt : 0;
      if (away === 0 && look.idle > 3) {
        const behind = sitting.yaw + Math.PI;
        const to = Math.atan2(fx0 - FIGHT.x, fz0 - FIGHT.z);
        const most = Math.max(-1.15, Math.min(1.15, turn(behind, to)));
        o.yaw += turn(o.yaw, behind + most) * (1 - Math.exp(-dt * 1.6));
      }
      look.yaw = o.yaw;
    }
    const cp = Math.cos(o.pitch);
    const ox = Math.sin(o.yaw) * cp;
    const oy = Math.sin(o.pitch);
    const oz = Math.cos(o.yaw) * cp;
    // In a cell its walls stop the camera too, but not the bars.
    const cell = jailed() ? station() : null;
    const walled =
      !!cell && ox * Math.sin(cell.yaw) + oz * Math.cos(cell.yaw) < 0.75 * cp;
    const room =
      away > 0
        ? back + (3 + FIGHT.wide) * away
        : walk.clearance(hx, hy, hz, ox, oy, oz, back, !walled) - 0.25;
    const want = Math.max(0.4, Math.min(back + (3 + FIGHT.wide) * away, room));
    // Snap in at once when blocked; ease back out.
    o.shown =
      want < o.shown
        ? want
        : o.shown + (want - o.shown) * (1 - Math.exp(-dt * 4));
    let ex = hx + ox * o.shown;
    let ey = hy + oy * o.shown;
    let ez = hz + oz * o.shown;
    ey = Math.max(ey, groundAt(ex, ez) + 0.3, hy - 0.7 - 20 * (1 - away));
    // Never under the river, which has no inside.
    if (groundAt(ex, ez) < 0) ey = Math.max(ey, 0.3);
    if (jolt.current > 0) {
      jolt.current = Math.max(0, jolt.current - dt * 2.6);
      if (!calm.current)
        ey += Math.sin(jolt.current * 21) * 0.09 * jolt.current;
    }
    if (!Number.isFinite(ex + ey + ez)) {
      ex = hx;
      ey = hy + 2;
      ez = hz + 4;
    }
    let look: [number, number, number] = [hx, hy, hz];
    // The emperor's moment: from a seat, over to his box and back.
    const eyes = stare.current;
    const drawn =
      !!sitting &&
      p.sit &&
      XEUS.look &&
      !guide.get().open &&
      performance.now() - eyes.dragged > 2500;
    eyes.k = sitting
      ? Math.min(1, Math.max(0, eyes.k + (drawn ? dt : -dt) / 1.1))
      : 0;
    if (eyes.k > 0) {
      const k = eyes.k * eyes.k * (3 - 2 * eyes.k);
      const mix = (a: number, b: number) => a + (b - a) * k;
      [ex, ey, ez] = [
        mix(ex, XEUS.eye[0]),
        mix(ey, XEUS.eye[1]),
        mix(ez, XEUS.eye[2]),
      ];
      look = [mix(hx, XEUS.at[0]), mix(hy, XEUS.at[1]), mix(hz, XEUS.at[2])];
    }
    camera.position.set(ex, ey, ez);
    // From high up the depth is spread further out, or roofs would flicker.
    if (flying.current) {
      const near = Math.max(STREET_NEAR, Math.min(5, o.shown * 0.2));
      if (Math.abs(near / camera.near - 1) > 0.08) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
    }
    camera.lookAt(...look);
    PLAYER.eye = [ex, ey, ez];
    PLAYER.look = look;

    // In a life: where we are, for the server and the other players; less often
    // when standing still.
    if (life) {
      sendClock.current += dt;
      const flags = moveFlags({
        airborne: p.airborne,
        sitting: !!sitting,
        riding: HORSE.riding && !HORSE.cart,
        chased: CRIME.seen,
        boat: BOAT.on,
        balloon: BALLOON.on,
      });
      const pace = HORSE.riding ? s.speed : p.speed;
      const was = lastSent.current;
      const still =
        Math.hypot(fx0 - was.x, fy0 - was.y, fz0 - was.z) < 0.02 &&
        Math.abs(turn(was.yaw, PLAYER.yaw)) < 0.03 &&
        flags === was.flags &&
        pace < 0.1 &&
        was.speed < 0.1;
      // Nobody sees a spectator: now and then is enough.
      const idle = sitting && venueIn(fx0, fz0) ? 5 : 1;
      if (sendClock.current >= (still ? idle : 1 / MOVE_RATE)) {
        sendClock.current = 0;
        lifeActions.move({
          x: fx0,
          y: fy0,
          z: fz0,
          yaw: PLAYER.yaw,
          speed: pace,
          flags,
        });
        lastSent.current = {
          x: fx0,
          y: fy0,
          z: fz0,
          yaw: PLAYER.yaw,
          speed: pace,
          flags,
        };
      }
    }
  });

  const Show = show && SHOWS[show];
  return (
    <>
      <group ref={figure} visible={walk !== null}>
        <Suspense fallback={null}>
          <Citizen pose={pose.current} character={character} own />
        </Suspense>
      </group>
      {walk && (
        <Suspense fallback={null}>
          <Bleeding walk={walk} />
          <Townspeople walk={walk} />
          <LifeProps walk={walk} />
          <Stables walk={walk} />
          <Rails walk={walk} />
          <Riders walk={walk} />
          <Buildings walk={walk} />
          <Watch walk={walk} />
          <Museum />
          <Emperor walk={walk} />
          <Wakes />
          <Others />
          <Scenes walk={walk} />
        </Suspense>
      )}
      {walk && course && (
        <Suspense fallback={null}>
          <Course walk={walk} />
        </Suspense>
      )}
      {walk && Show && (
        <Suspense fallback={null}>
          <Show />
        </Suspense>
      )}
    </>
  );
}
