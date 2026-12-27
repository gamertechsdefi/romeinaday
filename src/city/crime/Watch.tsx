"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import { venueIn } from "../arena/venues";
import { bleed, mark } from "../fx/blood";
import { getLife, lifeActions } from "../life/store";
import { placeOf, remote, type Sample, seenPlayers } from "../net/presence";
import { FLAG } from "../net/protocol";
import { playNow } from "../play/state";
import { BY_CARTS } from "../ride/cart";
import { dropHorse, herd } from "../ride/herd";
import { HORSE, SADDLE } from "../ride/horse";
import { RIDERS, unseat } from "../ride/riders-out";
import {
  DRAGS_MS,
  findRide,
  GUARD_COAT,
  type Ride,
  riderCoat,
  SNATCH,
} from "../ride/snatch";
import { swims } from "../swim/place";
import Citizen, { newPose } from "../walk/Citizen";
import { type Knock, takeKnocks } from "../walk/contact";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { personAt, STREET, turnOn } from "../walk/Townspeople";
import {
  cutBy,
  FOES,
  floored,
  LIES_S,
  rodeDown,
  strike,
  trampling,
} from "./brawl";
import {
  GUARDS,
  GUARDS_MOST,
  type Guard,
  hitGuard,
  makeChase,
  shoveGuard,
} from "./chase";
import { blowOf } from "./kit";
import { begins, HANDS, MOVES, type MoveId, meets, REELS_S } from "./moves";
import {
  BLOW_REACH,
  DOWN_S,
  HEAT,
  leaves,
  NOTICED,
  PICK_S,
  REACH,
  REST_S,
  ROB_S,
  SLIPS,
  TIMES,
} from "./rules";
import {
  CRIME,
  cool,
  crimeNow,
  earn,
  type Foe,
  heatNow,
  hitThem,
  isThief,
  jailed,
  killing,
  kitNow,
  laidLow,
  type Mark,
  note,
  show,
  wrong,
} from "./state";
import { beatVisitor, heal } from "./visitor";

const LOOKS = Array.from({ length: GUARDS_MOST }, (_, i) => ({
  name: "The watch",
  sex: "male" as const,
  skin: (i * 2 + 1) % 6,
  face: (i * 4 + 2) % 6,
  hair: "Hair_Buzzed",
  hairColor: "#2b1d14",
  origin: "",
}));

function Guardsman({ i }: { i: number }) {
  const group = useRef<Group>(null);
  const pose = useRef(newPose());
  const key = `guard${i}`;
  const touch = useMemo(() => ({ falls: true, who: key }), [key]);
  useEffect(() => () => dropHorse(key), [key]);
  useFrame((_, delta) => {
    const g = GUARDS[i];
    const o = group.current;
    if (!o) return;
    o.visible = g.on;
    pose.current.away = !g.on;
    if (!g.on || !g.mounted) dropHorse(key);
    if (!g.on) return;
    o.position.set(g.x, g.y, g.z);
    o.rotation.y = g.yaw;
    const p = pose.current;
    p.ride = g.mounted && g.down <= 0 ? 1 : 0;
    p.speed = g.mounted ? 0 : g.speed;
    p.strike = g.struck;
    p.fallen = g.down > 0;
    p.lift = 0;
    if (g.mounted) {
      const h = herd().put(key, g, GUARD_COAT, Math.min(delta, 0.1));
      p.lift = (SADDLE + h.rise) * p.ride;
      p.tilt = h.tilt;
      p.gallop = Math.min(1, Math.max(0, (g.speed - 5) / 4));
    }
  });
  return (
    <group ref={group} visible={false}>
      <Citizen pose={pose.current} character={LOOKS[i]} watch touch={touch} />
    </group>
  );
}

const sample: Sample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, speed: 0, flags: 0 };

/** Where a mark is now, or null if gone. */
function whereIs(m: Mark | Foe): { x: number; z: number } | null {
  if (m.kind === "guard") return GUARDS[m.id];
  if (m.kind === "rider") return RIDERS.all[m.id] ?? null;
  // The dead too, for their purse.
  if (m.kind === "stranger") return FOES.get(m.id) ?? personAt(m.id);
  const r = remote(m.id);
  return r ? placeOf(r, sample) : null;
}

/** Whom a blow would land on: another player, the watch, or a passer-by. */
function findFoe(): Foe | null {
  let best: Foe | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  const nearer = (x: number, z: number) => {
    const dx = x - PLAYER.x;
    const dz = z - PLAYER.z;
    const d = Math.hypot(dx, dz);
    if (d >= BLOW_REACH + 0.3) return false;
    // Whoever they are facing, before someone a little nearer behind them.
    const before =
      (dx * Math.sin(PLAYER.yaw) + dz * Math.cos(PLAYER.yaw)) / (d || 1);
    if (d - 0.6 * before >= bestD) return false;
    bestD = d - 0.6 * before;
    return true;
  };
  // Not another player from the saddle.
  for (const id of HORSE.riding ? [] : seenPlayers()) {
    const r = remote(id);
    const s = r && placeOf(r, sample);
    if (!s || s.flags & FLAG.asleep || swims(s.y)) continue;
    if (Date.now() - r.fell < DOWN_S * 1000) continue;
    if (nearer(s.x, s.z)) best = { kind: "player", id, name: r.who.name };
  }
  GUARDS.forEach((g, i) => {
    if (g.on && g.down <= 0 && nearer(g.x, g.z))
      best = { kind: "guard", id: i, name: "Watchman" };
  });
  RIDERS.all.forEach((r, i) => {
    if (r.on && !r.taken && r.down <= 0 && nearer(r.x, r.z))
      best = { kind: "rider", id: i, name: "Rider" };
  });
  // Whoever is fighting back comes before those only passing.
  for (const [i, f] of FOES)
    if (f.mode !== "dead" && nearer(f.x, f.z))
      best = { kind: "stranger", id: i, name: f.name };
  if (best) return best;
  return STREET.i >= 0 && STREET.d < 1.7
    ? { kind: "stranger", id: STREET.i, name: "passer-by" }
    : null;
}

/** Down with whoever is on it, and the player up in their place. */
async function snatch(ride: Ride, walk: Walk) {
  const { kind, id } = ride;
  const what =
    kind === "rider"
      ? RIDERS.all[id]
      : kind === "guard"
        ? GUARDS[id]
        : BY_CARTS.find((c) => c.i === id);
  if (!what) return;
  const coat = kind === "rider" ? riderCoat(id) : GUARD_COAT;
  const up = () => {
    const { x, y, z, yaw } = what;
    const cart = kind === "cart" || kind === "mine" ? id : null;
    SNATCH.mount = { x, y, z, yaw, coat, cart };
  };
  if (kind === "mine") return up();
  SNATCH.busy = true;
  CRIME.at = Date.now();
  const since = Date.now();
  // Towards the player, who has them by the tunic.
  const d = Math.hypot(PLAYER.x - what.x, PLAYER.z - what.z) || 1;
  const nx = (PLAYER.x - what.x) / d;
  const nz = (PLAYER.z - what.z) / d;
  PLAYER.yaw = Math.atan2(-nx, -nz);
  const r = kind === "rider" ? RIDERS.all[id] : null;
  const g = kind === "guard" ? GUARDS[id] : null;
  if (r && !unseat(id, nx, nz)) r.down = Math.max(r.down, 3);
  if (g) Object.assign(g, { down: Math.max(g.down, 3.5), speed: 0, lands: -1 });
  try {
    if (getLife().living) {
      const type = kind === "cart" ? "stealCart" : "snatchHorse";
      if (!(await lifeActions.act({ type }))) return;
    } else {
      wrong(HEAT.horse);
      note(
        kind === "cart" ? "Thief! My cart!" : "Stop, thief! That's my horse!",
      );
    }
    await new Promise((done) =>
      setTimeout(done, Math.max(0, since + DRAGS_MS - Date.now())),
    );
    up();
    if (r) {
      // On the ground where they fell, beside it.
      r.x += Math.cos(r.yaw) * 1.05 * r.off;
      r.z -= Math.sin(r.yaw) * 1.05 * r.off;
      r.taken = true;
    }
    if (g) {
      g.mounted = false;
      shoveGuard(g, walk, nx, nz, 1);
    }
  } finally {
    SNATCH.busy = false;
  }
}

/** One of the watch, run into by the player's horse. */
function ramGuard(k: Knock, walk: Walk) {
  const g = GUARDS[Number(k.who.slice(5))];
  if (!g?.on || g.down > 0 || g.mounted || !k.down) return;
  const felled = hitGuard(g, trampling(k.speed));
  bleed(g.x, g.y + 1.1, g.z, k.nx, k.nz, k.speed / 9);
  hitThem("Watchman", g.health);
  rodeDown(k.speed, felled);
  if (felled) return;
  // Knocked out of the way, as far as there is room.
  shoveGuard(g, walk, k.nx, k.nz, 1.2);
}

/** A blow lands, on whoever is still there to be hit. */
function lands(foe: Foe, move: MoveId, walk: Walk) {
  CRIME.at = Date.now();
  CRIME.task = null;
  const them = whereIs(foe);
  const d = them ? Math.hypot(them.x - PLAYER.x, them.z - PLAYER.z) || 1 : 1;
  const nx = them ? (them.x - PLAYER.x) / d : 0;
  const nz = them ? (them.z - PLAYER.z) / d : 0;
  if (foe.kind === "player") return lifeActions.strike(foe.id, foe.name, move);
  if (foe.kind === "guard") {
    const g = GUARDS[foe.id];
    const felled = hitGuard(g, blowOf(kitNow()) * MOVES[move].harm);
    bleed(g.x - nx * 0.14, g.y + 1.25, g.z - nz * 0.14, nx, nz, cutBy(move));
    hitThem(foe.name, g.health);
    if (!felled && move !== "quick" && !g.mounted) {
      shoveGuard(g, walk, nx, nz, move === "kick" ? 0.9 : 0.45);
      g.cool = Math.max(g.cool, REELS_S);
    }
    if (!lifeActions.brawl(felled ? "fell" : "guard")) {
      if (felled) killing();
      else wrong(HEAT.watch);
    }
    if (felled) note("He is down, and the rest will want you for it");
    return;
  }
  if (foe.kind === "rider") {
    const r = RIDERS.all[foe.id];
    if (!r || !unseat(foe.id, nx, nz)) return;
    bleed(r.x, r.y + 1.5, r.z, nx, nz, cutBy(move) * 0.7);
    note("Off his horse!", 1800);
    if (!lifeActions.brawl("hit")) wrong(HEAT.struck);
    return;
  }
  const f = turnOn(foe.id);
  if (!f || f.mode === "dead") return;
  const dead = strike(f, move, walk.state.speed > 3.2);
  if (lifeActions.brawl(dead ? "kill" : "hit")) return;
  if (!dead) return wrong(HEAT.struck);
  killing();
  const n = 2 + Math.floor(Math.random() * 6);
  earn(n);
  note(`${f.name} is dead. You take ${n} denarii`);
}

/** A watchman's blow arrives. */
function watchLands(g: Guard) {
  const how = meets("quick", g, PLAYER);
  if (how === "dodged") return;
  if (how === "parried") {
    g.cool += REELS_S;
    return note("Turned aside! Now strike", 1300);
  }
  CRIME.task = null;
  const kept = how === "guarded";
  if (!lifeActions.brawl(kept ? "watchguard" : "watch"))
    beatVisitor(kept ? TIMES.hurtguard : 1);
}

/** The nearest purse there is to put a hand in. */
function findMark(): Mark | null {
  let best: Mark | null = null;
  let bestD = REACH;
  for (const id of seenPlayers()) {
    const r = remote(id);
    const s = r && placeOf(r, sample);
    if (!s || swims(s.y)) continue;
    const thief = isThief(id);
    if (Date.now() - r.fell < DOWN_S * 1000) continue;
    if (s.flags & FLAG.asleep || (!thief && s.flags & FLAG.riding)) continue;
    const d = Math.hypot(s.x - PLAYER.x, s.z - PLAYER.z) - (thief ? 1 : 0);
    if (d < bestD) {
      bestD = d;
      best = {
        kind: thief ? "thief" : "player",
        id,
        label: thief ? "Take back what is yours" : `Rob ${r.who.name}`,
      };
    }
  }
  if (best) return best;
  // Whoever lies there, or is on the way off, as long as they aren't fighting.
  let lying: Mark | null = null;
  let lyingD = REACH;
  for (const [i, f] of FOES) {
    if (f.robbed || f.mode === "fight") continue;
    if (f.mode === "dead" && f.t > LIES_S) continue;
    const d = Math.hypot(f.x - PLAYER.x, f.z - PLAYER.z);
    if (d >= lyingD) continue;
    lyingD = d;
    lying = {
      kind: "stranger",
      id: i,
      label: floored(f) ? "Empty their purse" : "Pick a pocket",
    };
  }
  if (lying) return lying;
  return STREET.i >= 0 && STREET.d < 1.7 && !FOES.has(STREET.i)
    ? { kind: "stranger", id: STREET.i, label: "Pick a pocket" }
    : null;
}

/**
 * Crime and its consequences: the hand in the purse, and the watch that
 * comes running. All on this device but the money and the heat, which in a
 * life are the server's.
 */
export default function Watch({ walk }: { walk: Walk }) {
  const chase = useMemo(() => makeChase(walk), [walk]);
  // Bodies are made the first time they are needed, and kept.
  const [bodies, setBodies] = useState(0);
  const look = useRef(0);
  useEffect(() => () => chase.clear(), [chase]);
  useEffect(() => {
    // For tests in development, like `__walk`.
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, {
        __crime: { CRIME, GUARDS, STREET, personAt, FOES, show },
      });
  }, []);

  /** When somebody last stood up to them within reach, ms. */
  const hostileAt = useRef(0);
  /** A blow on its way: whom it was meant for, and when it lands, ms. */
  const blow = useRef<{ foe: Foe | null; move: MoveId; at: number } | null>(
    null,
  );
  /** How far to the next drop of the player's own blood, metres. */
  const drips = useRef(0);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const now = Date.now();
    const lived = getLife();
    const life = lived.living ? lived.life : null;
    if (life) CRIME.heat = 0;
    else {
      cool(dt);
      heal(dt, walk.state.speed < 0.2);
    }
    const heat = heatNow();
    const stars = leaves(heat);
    if (stars > bodies) setBodies(stars);
    const inside = !!venueIn(PLAYER.x, PLAYER.z);
    const down = laidLow();
    const out = !down && !jailed();

    /* The hand in the purse. */
    const free =
      !CRIME.hiding &&
      !walk.state.swimming &&
      !inside &&
      out &&
      CRIME.beaten === 0 &&
      !lived.asleep &&
      !PLAYER.aloft &&
      !life?.carrying &&
      !life?.basket &&
      // In a bout, or at anything else, the hands have that to do.
      playNow().mode === null;
    // A blow can be struck from the saddle; a purse is out of reach.
    const able = free && !HORSE.riding;
    look.current -= dt;
    if (look.current <= 0) {
      look.current = 0.2;
      CRIME.mark = able && !CRIME.task ? findMark() : null;
      CRIME.foe = free ? findFoe() : null;
      SNATCH.can =
        able && !CRIME.task && !SNATCH.busy && !SNATCH.mount
          ? findRide()
          : null;
      const f = CRIME.foe;
      if (
        f &&
        (f.kind === "guard"
          ? stars > 0
          : f.kind === "stranger" && FOES.get(f.id)?.mode === "fight")
      )
        hostileAt.current = now;
    }
    if (SNATCH.press && SNATCH.can && able && !SNATCH.busy) {
      void snatch(SNATCH.can, walk);
      SNATCH.can = null;
    }
    SNATCH.press = false;
    for (const k of takeKnocks("guard")) ramGuard(k, walk);
    const wants = HANDS.move;
    if (
      wants &&
      free &&
      !(HORSE.riding && wants === "kick") &&
      now - HANDS.at > MOVES[HANDS.last].gap * 1000
    ) {
      // With nobody there it only beats the air.
      const foe = findFoe();
      begins(wants);
      CRIME.struckAt = now;
      const them = foe && whereIs(foe);
      if (them && !HORSE.riding)
        PLAYER.yaw = Math.atan2(them.x - PLAYER.x, them.z - PLAYER.z);
      blow.current = { foe, move: wants, at: now + MOVES[wants].lands * 1000 };
    }
    const due = blow.current;
    if (due && now >= due.at) {
      blow.current = null;
      const them = due.foe && whereIs(due.foe);
      const still =
        them &&
        Math.hypot(them.x - PLAYER.x, them.z - PLAYER.z) < BLOW_REACH + 0.6;
      const foe = still ? due.foe : findFoe();
      if (foe && free) lands(foe, due.move, walk);
    }
    // On guard, they face whoever is at them.
    if (HANDS.up && CRIME.foe && now - hostileAt.current < 1500) {
      const them = whereIs(CRIME.foe);
      if (them) PLAYER.yaw = Math.atan2(them.x - PLAYER.x, them.z - PLAYER.z);
    }
    if (crimeNow().health < 40 && walk.state.grounded) {
      drips.current -= walk.state.speed * dt;
      if (drips.current < 0) {
        drips.current = 0.6 + Math.random() * 1.2;
        const { x, y, z } = PLAYER;
        mark(x, y, z, 0.03 + Math.random() * 0.03);
      }
    }
    const wrongdoing = () => {
      CRIME.at = Date.now();
    };
    if (CRIME.press && HORSE.riding) note("Get down from your horse to steal");
    else if (CRIME.press && (life?.carrying || life?.basket))
      note("Your hands are full");
    const lain =
      CRIME.mark?.kind === "stranger" ? FOES.get(CRIME.mark.id) : undefined;
    const cold = !!lain && floored(lain);
    if (
      CRIME.press &&
      CRIME.mark?.kind === "stranger" &&
      !CRIME.task &&
      !cold &&
      now - CRIME.at < REST_S * 1000
    )
      // Said at once, not after they have stood there for nothing.
      note("Not so soon: lie low a moment");
    else if (CRIME.press && CRIME.mark && !CRIME.task) {
      const mark = CRIME.mark;
      const task = {
        mark,
        t: 0,
        of: mark.kind === "stranger" ? PICK_S : ROB_S,
        left: false,
        cold,
      };
      CRIME.task = task;
      if (mark.kind !== "stranger")
        lifeActions.rob(mark.id).then((ok) => {
          if (!ok && CRIME.task === task) CRIME.task = null;
        });
    }
    CRIME.press = false;
    const task = CRIME.task;
    if (task) {
      task.t += dt;
      const at = whereIs(task.mark);
      const d = at ? Math.hypot(at.x - PLAYER.x, at.z - PLAYER.z) : 99;
      if (!able || d > SLIPS) {
        CRIME.task = null;
        if (able) note("Too far: stay close to them");
      } else if (task.t >= task.of) {
        CRIME.task = null;
        // Between players the server has the last word, and says it.
        if (task.mark.kind !== "stranger") wrongdoing();
        else if (life) {
          wrongdoing();
          const id = task.mark.id;
          const was = life.heat;
          const { cold } = task;
          lifeActions.act({ type: "pickPocket", cold }).then((ok) => {
            const f = FOES.get(id);
            if (ok && f) f.robbed = true;
            if (cold) return;
            // Felt it: they won't stand for that.
            if (heatNow() - was >= HEAT.noticed - 1) turnOn(id);
          });
        } else {
          wrongdoing();
          const felt = !task.cold && Math.random() < NOTICED;
          const f = FOES.get(task.mark.id);
          if (f && !felt) f.robbed = true;
          wrong(felt ? HEAT.noticed : HEAT.picked);
          if (felt) turnOn(task.mark.id);
          else earn(1 + Math.floor(Math.random() * 4));
          note(
            felt
              ? "Thief! They felt your hand"
              : "Got it! Start a life in Rome to keep what you take",
          );
        }
      }
    }

    /* The watch. */
    const fresh = (now - Math.max(CRIME.at, CRIME.seenAt)) / 1000;
    const r = chase.update(
      {
        x: PLAYER.x,
        y: PLAYER.y,
        z: PLAYER.z,
        yaw: PLAYER.yaw,
        riding: HORSE.riding,
        speed: walk.state.speed,
        hidden: CRIME.hiding,
        crowd: inside,
        down,
      },
      out ? stars : 0,
      fresh,
      dt,
    );
    if (r.seen) CRIME.seenAt = now;
    CRIME.seen = r.seen;
    for (const g of r.hits) watchLands(g);
    if (stars === 0) CRIME.hiding = false;

    show({
      stars,
      seen: now - CRIME.seenAt < 700,
      hiding: CRIME.hiding,
      crowd: inside,
      downed: CRIME.downed > now,
      beaten:
        CRIME.beaten > 0
          ? Math.max(1, Math.ceil((CRIME.beaten - now) / 1000))
          : 0,
      cells: CRIME.cells > now ? Math.ceil((CRIME.cells - now) / 1000) : 0,
      mark: CRIME.mark?.label ?? null,
      foe: CRIME.foe?.name ?? null,
      snatch: SNATCH.can?.label ?? null,
      hostile: now - hostileAt.current < 4000,
    });
    // One object for as long as one task lasts, or the bar would restart.
    if (!!CRIME.task !== !!shownTask.current) {
      shownTask.current = CRIME.task
        ? {
            label:
              CRIME.task.mark.kind === "stranger"
                ? "Picking a pocket: stay close"
                : `${CRIME.task.mark.label}: stay close`,
            seconds: CRIME.task.of,
          }
        : null;
      show({ task: shownTask.current });
    }
  });
  const shownTask = useRef<{ label: string; seconds: number } | null>(null);

  return (
    <Suspense fallback={null}>
      {Array.from({ length: Math.min(GUARDS_MOST, bodies) }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they are their number
        <Guardsman key={i} i={i} />
      ))}
    </Suspense>
  );
}
