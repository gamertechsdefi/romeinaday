/**
 * Collision for walking the streets, with Rapier.
 *
 * The world is static except for the player, so there are no rigid bodies:
 * only colliders, and Rapier's kinematic character controller, which slides
 * the player's capsule along walls, climbs kerbs and steps, and keeps it on
 * the ground. Plain TypeScript, no React or rendering, so a game server can
 * run the same movement.
 *
 * The collision shapes are the city's own triangles (see solid.ts), cut into
 * cells and built only around the player: the city has millions of triangles,
 * and only a few hundred metres of it can be touched at once. A region of the
 * city is read into cells the first time the player comes near it; the cells
 * within reach are turned into colliders, a few each frame, and taken out
 * again once left behind.
 */
import type {
  Collider,
  KinematicCharacterController,
  World,
} from "@dimforge/rapier3d";
import {
  Box3,
  type BufferGeometry,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type Object3D,
  Sphere,
} from "three";
import { AFLOAT, FLOATS_AT } from "../swim/place";
import { groundAt } from "../world/heightfield";
import { isSolid } from "./solid";

/** The player's capsule: 1.7 m tall, 0.6 m across; broader on a horse. */
export const RADIUS = 0.3;
const RIDING_RADIUS = 0.45;
const HALF_HEIGHT = 0.55;
/** From the feet to the capsule's centre. */
const CENTRE = HALF_HEIGHT + RADIUS;
/** Gap the controller keeps from surfaces. */
const OFFSET = 0.02;

const GRAVITY = 9.81;
const JUMP_SPEED = 4.2;
/** Steps and kerbs up to this high are climbed without jumping. */
const STEP_HEIGHT = 0.45;
/** Down slopes and stairs, keep to the ground rather than hopping off it. */
const SNAP = 0.5;
/** The steepest that can be walked up, degrees. */
const CLIMBS = 50;
/**
 * What a run-up is worth, from none (`from` metres a second) to all of it
 * (`to`): so many more degrees of slope, and so much more height to a step.
 */
const RUN_UP = {
  foot: { from: 2, to: 4.4, slope: 10, step: 0.15 },
  horse: { from: 3, to: 9, slope: 15, step: 0.4 },
};
/** Uphill of this rise a metre, even a run-up is slowed. */
const HARD_GOING = 0.7;
/** How high the eye is that looks for what is in the way. */
const EYE = 1.1;
/** How long a step's height is held while crossing onto it. */
const STEP_HOLD = 0.3;
/** With a horse, or hands full, the river is waded to about knee deep. */
const DEEPEST_WADE = -0.6;
/** Standing again once the feet have the bottom this near the surface. */
const STANDS = AFLOAT + 0.12;

/** Collision cells, and the larger regions they are read in by. */
const CELL = 128;
const REGION = 512;
/** Read regions this near, build cells this near, drop them this far. */
const READ_RADIUS = 320;
const BUILD_RADIUS = 150;
const DROP_RADIUS = 330;

type Source = { mesh: Mesh; box: Box3 };
type Cell = { tris: number[]; collider: Collider | null };

const key = (i: number, j: number) => `${i},${j}`;

let ready: Promise<void> | null = null;
let RAPIER: typeof import("@dimforge/rapier3d");
/**
 * Load Rapier once. It is over a megabyte, so it is a file of its own, which
 * the browser keeps, and comes in after the page.
 */
export function loadPhysics() {
  ready ??= import("@dimforge/rapier3d").then((m) => {
    RAPIER = m;
  });
  return ready;
}

/** The walker's input for one frame, already turned into world directions. */
export type Intent = {
  /** Desired horizontal velocity, metres per second. */
  vx: number;
  vz: number;
  jump: boolean;
  /** Nothing keeps them out of deep water. */
  swim?: boolean;
};

export type Walk = ReturnType<typeof createWalk>;

/**
 * Set up collision for everything flagged solid under `scene`, with the
 * player standing at (x, z). Call loadPhysics() first.
 */
/**
 * `from`, if given, is a height just above the floor to stand on: under a
 * roof, the spawn finds the floor beneath it, not the roof.
 */
export function createWalk(
  scene: Object3D,
  x: number,
  z: number,
  from?: number,
) {
  const world: World = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const controller: KinematicCharacterController =
    world.createCharacterController(OFFSET);
  controller.setUp({ x: 0, y: 1, z: 0 });
  // Rapier's own autostep won't climb while snapping to the ground is on
  // (0.21): steps are climbed by stepUp() below instead.
  controller.disableAutostep();
  controller.enableSnapToGround(SNAP);
  controller.setMaxSlopeClimbAngle((CLIMBS * Math.PI) / 180);
  controller.setMinSlopeSlideAngle((66 * Math.PI) / 180);
  controller.setSlideEnabled(true);

  const sources = collectSources(scene);
  const regions = new Set<string>();
  const cells = new Map<string, Cell>();

  function readRegion(ri: number, rj: number) {
    const k = key(ri, rj);
    if (regions.has(k)) return;
    regions.add(k);
    const region = new Box3();
    region.min.set(ri * REGION, Number.NEGATIVE_INFINITY, rj * REGION);
    region.max.set(
      (ri + 1) * REGION,
      Number.POSITIVE_INFINITY,
      (rj + 1) * REGION,
    );
    for (const s of sources) {
      if (s.box.intersectsBox(region)) readInto(s.mesh, region, cells);
    }
  }

  function buildCell(k: string) {
    const cell = cells.get(k);
    if (!cell || cell.collider || cell.tris.length === 0) return;
    const vertices = new Float32Array(cell.tris);
    const indices = new Uint32Array(vertices.length / 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    const desc = RAPIER.ColliderDesc.trimesh(
      vertices,
      indices,
      RAPIER.TriMeshFlags.MERGE_DUPLICATE_VERTICES |
        RAPIER.TriMeshFlags.DELETE_DEGENERATE_TRIANGLES,
    );
    cell.collider = world.createCollider(desc);
  }

  /**
   * Read and build what is near (x, z). The cells right around the player
   * are built at once, so there is always ground underfoot; the rest at most
   * `budget` a call, so walking on doesn't stall a frame.
   */
  function stream(px: number, pz: number, budget: number) {
    for (
      let ri = Math.floor((px - READ_RADIUS) / REGION);
      ri <= Math.floor((px + READ_RADIUS) / REGION);
      ri++
    ) {
      for (
        let rj = Math.floor((pz - READ_RADIUS) / REGION);
        rj <= Math.floor((pz + READ_RADIUS) / REGION);
        rj++
      ) {
        readRegion(ri, rj);
      }
    }

    const ci = Math.floor(px / CELL);
    const cj = Math.floor(pz / CELL);
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) buildCell(key(i, j));
    }
    const reach = Math.ceil(BUILD_RADIUS / CELL);
    let left = budget;
    for (let i = ci - reach; i <= ci + reach && left > 0; i++) {
      for (let j = cj - reach; j <= cj + reach && left > 0; j++) {
        const cell = cells.get(key(i, j));
        if (!cell || cell.collider || cell.tris.length === 0) continue;
        if (cellDistance(i, j, px, pz) > BUILD_RADIUS) continue;
        buildCell(key(i, j));
        left--;
      }
    }

    for (const [k, cell] of cells) {
      if (!cell.collider) continue;
      const [i, j] = k.split(",").map(Number);
      if (cellDistance(i, j, px, pz) > DROP_RADIUS) {
        world.removeCollider(cell.collider, false);
        cell.collider = null;
      }
    }
  }

  // Stand on whatever is highest at the spawn point: a pavement, a bridge.
  stream(x, z, Number.POSITIVE_INFINITY);
  world.step();
  const top = from ?? groundAt(x, z) + 300;
  const hit = world.castRay(
    new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 }),
    600,
    true,
  );
  const feet = hit ? top - hit.timeOfImpact : groundAt(x, z);

  const player = world.createCollider(
    RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS).setTranslation(
      x,
      feet + CENTRE + OFFSET,
      z,
    ),
  );

  let radius = RADIUS;
  /** Disposed of: nothing more to take out of it. */
  let gone = false;
  /** Boxes that stop a body but not the camera. */
  const blocks = new Set<number>();

  /** Where the player's feet are, and how they are moving. */
  const state = {
    x,
    y: feet,
    z,
    vy: 0,
    grounded: true,
    /** Horizontal speed actually achieved, metres per second. */
    speed: 0,
    /** Out of their depth: the water has their weight. */
    swimming: false,
    /** Seconds left holding the height of a step just climbed. */
    stepHold: 0,
  };

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });

  /** 0..1: how much of a run-up this speed is. */
  const runUp = (speed: number) => {
    const { from, to } = radius === RADIUS ? RUN_UP.foot : RUN_UP.horse;
    return Math.min(1, Math.max(0, (speed - from) / (to - from)));
  };
  /** How high a step can be taken at this speed. */
  const stepAt = (speed: number) =>
    STEP_HEIGHT +
    runUp(speed) * (radius === RADIUS ? RUN_UP.foot : RUN_UP.horse).step;

  /** The top of what is under (x, z), from `up` above y to `down` below. */
  function under(x: number, y: number, z: number, up: number, down: number) {
    ray.origin = { x, y: y + up, z };
    ray.dir = { x: 0, y: -1, z: 0 };
    const hit = world.castRay(
      ray,
      up + down,
      true,
      undefined,
      undefined,
      player,
    );
    return hit ? y + up - hit.timeOfImpact : null;
  }

  /**
   * How steeply the ground goes up ahead, metres a metre: 0 on the level,
   * downhill, before a step, and where it is too steep for `most`.
   */
  function uphill(ux: number, uz: number, most: number) {
    const { x, y, z } = state;
    const here = under(x, y, z, 0.6, 0.8);
    if (here === null) return 0;
    let last = here;
    let least = Number.POSITIVE_INFINITY;
    // Rising all the way, and evenly: a slope, not a step.
    for (const d of [0.25, 0.5, 0.75]) {
      const next = under(x + ux * d, last, z + uz * d, 0.7, 0.4);
      if (next === null) return 0;
      const rise = (next - last) / 0.25;
      if (rise > most) return 0;
      least = Math.min(least, rise);
      last = next;
    }
    return least > 0.03 ? (last - here) / 0.75 : 0;
  }

  /**
   * Is there a step ahead, along (ux, uz)? Rise by up to a step's height,
   * reach over the edge by a capsule's radius, and settle onto what is there.
   * Returns how high it is, or null for a wall (or nothing higher).
   */
  function stepAhead(ux: number, uz: number, most: number) {
    const start = player.translation();
    const at = (x: number, y: number, z: number) =>
      player.setTranslation({ x, y, z });
    // Snapping would pull the lifted capsule straight back down.
    controller.disableSnapToGround();
    try {
      controller.computeColliderMovement(player, {
        x: 0,
        y: most,
        z: 0,
      });
      const up = controller.computedMovement().y;
      if (up < 0.05) return null;
      at(start.x, start.y + up, start.z);
      const reach = radius + 0.12;
      controller.computeColliderMovement(player, {
        x: ux * reach,
        y: 0,
        z: uz * reach,
      });
      const over = controller.computedMovement();
      if (Math.hypot(over.x, over.z) < reach * 0.5) return null;
      at(start.x + over.x, start.y + up, start.z + over.z);
      controller.computeColliderMovement(player, {
        x: 0,
        y: -(up + 0.05),
        z: 0,
      });
      const down = controller.computedMovement().y;
      if (!controller.computedGrounded()) return null;
      const rise = up + down;
      return rise > 0.02 && rise <= most + 0.01 ? rise : null;
    } finally {
      at(start.x, start.y, start.z);
      controller.enableSnapToGround(SNAP);
    }
  }

  return {
    state,

    /** Something solid that is not in the city's own triangles: a box, turned
     * by `yaw`, standing on `y`. The camera sees past it, unless it is a
     * `wall` of a room. */
    block(
      at: { x: number; y: number; z: number; yaw: number },
      size: { w: number; h: number; d: number },
      wall = false,
    ) {
      const box = world.createCollider(
        RAPIER.ColliderDesc.cuboid(size.w / 2, size.h / 2, size.d / 2)
          .setTranslation(at.x, at.y + size.h / 2, at.z)
          .setRotation({
            x: 0,
            y: Math.sin(at.yaw / 2),
            z: 0,
            w: Math.cos(at.yaw / 2),
          }),
      );
      if (!wall) blocks.add(box.handle);
      /** Take it away again. */
      return () => {
        if (gone) return;
        blocks.delete(box.handle);
        world.removeCollider(box, false);
      };
    },

    /** Carried along by something else: a chariot, a boat; or the balloon,
     * so `high` that there is nothing to touch, and nothing need be built. */
    carry(x: number, y: number, z: number, speed: number, high = false) {
      if (!high) stream(x, z, 2);
      world.step();
      Object.assign(state, { x, y, z, speed, vy: 0, stepHold: 0 });
      state.grounded = true;
      state.swimming = false;
      player.setTranslation({ x, y: y + CENTRE + OFFSET, z });
    },

    /** On a horse, or off it again: as tall as before, but broader. */
    mounted(on: boolean) {
      radius = on ? RIDING_RADIUS : RADIUS;
      player.setRadius(radius);
      player.setHalfHeight(CENTRE - radius);
    },

    /** Move the player for one frame of `dt` seconds. */
    move(intent: Intent, dt: number) {
      stream(state.x, state.z, 2);
      // Colliders added or moved are only found by queries after a step.
      world.step();

      if (state.swimming) {
        // Held up to the neck, with a bob after a plunge.
        const pull = (FLOATS_AT - state.y) * 22 - state.vy * 6.5;
        state.vy += pull * dt;
        controller.disableSnapToGround();
        controller.computeColliderMovement(player, {
          x: intent.vx * dt,
          y: state.vy * dt,
          z: intent.vz * dt,
        });
        const by = controller.computedMovement();
        const aground = controller.computedGrounded();
        controller.enableSnapToGround(SNAP);
        state.speed = dt > 0 ? Math.hypot(by.x, by.z) / dt : 0;
        state.x += by.x;
        state.y += by.y;
        state.z += by.z;
        const bed = groundAt(state.x, state.z);
        if (state.y < bed - 1) state.y = bed + 0.05;
        state.grounded = aground;
        if (aground && state.y > STANDS) {
          state.swimming = false;
          state.vy = 0;
        }
        player.setTranslation({
          x: state.x,
          y: state.y + CENTRE + OFFSET,
          z: state.z,
        });
        return;
      }

      if (state.grounded && intent.jump) {
        state.vy = JUMP_SPEED;
        state.stepHold = 0;
      }
      // Just stepped up: hold the height, without gravity or snapping, while
      // crossing onto the tread.
      const holding = state.stepHold > 0;
      state.stepHold = Math.max(0, state.stepHold - dt);
      if (holding) {
        state.vy = 0;
        controller.disableSnapToGround();
      } else {
        state.vy = Math.max(-30, state.vy - GRAVITY * dt);
      }

      const wasGrounded = state.grounded || holding;
      const want = { x: intent.vx * dt, y: state.vy * dt, z: intent.vz * dt };
      const pace = Math.hypot(intent.vx, intent.vz);
      const keen = runUp(pace);
      const kinds = radius === RADIUS ? RUN_UP.foot : RUN_UP.horse;
      const most = ((CLIMBS + kinds.slope * keen) * Math.PI) / 180;
      controller.setMaxSlopeClimbAngle(most);
      // Up a slope they go along it, instead of into it and sliding off.
      const slope =
        wasGrounded && !holding && state.vy <= 0 && pace > 0.3
          ? uphill(intent.vx / pace, intent.vz / pace, Math.tan(most))
          : 0;
      if (slope > 0) {
        const k = 1 / (1 + 0.6 * Math.max(0, slope - HARD_GOING));
        want.x *= k;
        want.z *= k;
        want.y = pace * k * slope * dt;
      }
      controller.computeColliderMovement(player, want);
      let m = { ...controller.computedMovement() };
      state.grounded = controller.computedGrounded() || holding || slope > 0;
      if (holding) controller.enableSnapToGround(SNAP);

      // Held up by something low (a step, a kerb): climb onto it.
      const wanted = Math.hypot(want.x, want.z);
      if (wasGrounded && wanted > 1e-4 && Math.hypot(m.x, m.z) < wanted * 0.6) {
        const rise = stepAhead(want.x / wanted, want.z / wanted, stepAt(pace));
        if (rise !== null) {
          const start = player.translation();
          player.setTranslation({ x: start.x, y: start.y + rise, z: start.z });
          controller.disableSnapToGround();
          controller.computeColliderMovement(player, {
            x: want.x,
            y: 0,
            z: want.z,
          });
          const over = controller.computedMovement();
          controller.enableSnapToGround(SNAP);
          player.setTranslation(start);
          m = { x: over.x, y: rise, z: over.z };
          state.grounded = true;
          state.vy = 0;
          state.stepHold = STEP_HOLD;
        }
      }
      if (state.grounded && state.vy < 0) state.vy = 0;

      let nx = state.x + m.x;
      let nz = state.z + m.z;
      let ny = state.y + m.y;
      if (ny < AFLOAT && (intent.swim || !wasGrounded)) {
        state.swimming = true;
        // The water takes most of a fall.
        state.vy *= 0.45;
        state.stepHold = 0;
      } else if (ny < DEEPEST_WADE && !intent.swim && ny < state.y + 0.01) {
        // No further than the water's edge.
        nx = state.x;
        nz = state.z;
        ny = Math.max(ny, state.y);
      }
      // Never lost under the ground, should a gap ever open between cells.
      const ground = groundAt(nx, nz);
      if (ny < ground - 1.5) {
        ny = ground + 0.05;
        state.vy = 0;
      }

      state.speed = dt > 0 ? Math.hypot(nx - state.x, nz - state.z) / dt : 0;
      state.x = nx;
      state.y = ny;
      state.z = nz;
      player.setTranslation({ x: nx, y: ny + CENTRE + OFFSET, z: nz });
    },

    /**
     * How far a ray from (ox, oy, oz) along the unit direction (dx, dy, dz)
     * travels before it meets something solid, up to `max`. For keeping the
     * camera out of walls (`pastBlocks`: but not of open stalls).
     */
    clearance(
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
      max: number,
      pastBlocks = false,
    ) {
      ray.origin = { x: ox, y: oy, z: oz };
      ray.dir = { x: dx, y: dy, z: dz };
      const hit = world.castRay(
        ray,
        max,
        true,
        undefined,
        undefined,
        player,
        undefined,
        pastBlocks ? (c) => !blocks.has(c.handle) : undefined,
      );
      return hit ? hit.timeOfImpact : max;
    },

    /**
     * How far the way is clear for someone standing at (ox, feet, oz) and
     * going along (ux, uz), up to `max`: over whatever slopes and steps they
     * could climb at `speed`, to the first thing they could not.
     */
    way(
      ox: number,
      feet: number,
      oz: number,
      ux: number,
      uz: number,
      max: number,
      speed: number,
    ) {
      const step = stepAt(speed);
      const kinds = radius === RADIUS ? RUN_UP.foot : RUN_UP.horse;
      const steepest = Math.cos(
        ((CLIMBS + kinds.slope * runUp(speed)) * Math.PI) / 180,
      );
      let gone = 0;
      let y = feet + EYE;
      for (let i = 0; i < 30 && gone < max; i++) {
        ray.origin = { x: ox + ux * gone, y, z: oz + uz * gone };
        ray.dir = { x: ux, y: 0, z: uz };
        const hit = world.castRayAndGetNormal(
          ray,
          max - gone,
          true,
          undefined,
          undefined,
          player,
        );
        if (!hit) return max;
        const at = gone + hit.timeOfImpact;
        const past = at + 0.35;
        // What is met is the hillside itself, or a step in it, or a wall.
        const top = under(ox + ux * past, y, oz + uz * past, 1, 1.4);
        if (top === null) return at;
        if (Math.abs(hit.normal.y) < steepest) {
          const near = at - 0.15;
          const foot = under(ox + ux * near, y, oz + uz * near, 0, 3);
          if (foot === null || top - foot > step) return at;
        }
        gone = past;
        y = top + EYE;
      }
      return Math.min(gone, max);
    },

    /** Whether what is solid at (x, z) has been built yet. */
    built(x: number, z: number) {
      if (!regions.has(key(Math.floor(x / REGION), Math.floor(z / REGION))))
        return false;
      const cell = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
      return !cell || cell.tris.length === 0 || cell.collider !== null;
    },

    /**
     * The top of whatever is solid under (x, z), looking from `y` + `up` down
     * to `y` - `down`; null if nothing is there. For standing the townspeople
     * on pavements and steps.
     */
    floor(x: number, y: number, z: number, up = 1.2, down = 2.5) {
      return under(x, y, z, up, down);
    },

    /**
     * Put the player at (x, z), far off perhaps: build the collision there at
     * once, and stand on whatever is highest (a pavement, a quay, a bridge).
     */
    warp(x: number, z: number, from?: number) {
      stream(x, z, Number.POSITIVE_INFINITY);
      world.step();
      const top = from ?? groundAt(x, z) + 300;
      ray.origin = { x, y: top, z };
      ray.dir = { x: 0, y: -1, z: 0 };
      const hit = world.castRay(ray, 600, true, undefined, undefined, player);
      let feet = hit ? top - hit.timeOfImpact : groundAt(x, z);
      state.swimming = feet < FLOATS_AT;
      if (state.swimming) feet = FLOATS_AT;
      state.x = x;
      state.y = feet;
      state.z = z;
      state.vy = 0;
      state.speed = 0;
      state.stepHold = 0;
      state.grounded = true;
      player.setTranslation({ x, y: feet + CENTRE + OFFSET, z });
      return feet;
    },

    dispose() {
      gone = true;
      world.free();
    },
  };
}

function cellDistance(i: number, j: number, x: number, z: number) {
  const cx = Math.min(Math.max(x, i * CELL), (i + 1) * CELL);
  const cz = Math.min(Math.max(z, j * CELL), (j + 1) * CELL);
  return Math.hypot(x - cx, z - cz);
}

const box = new Box3();
function collectSources(scene: Object3D) {
  scene.updateMatrixWorld(true);
  const out: Source[] = [];
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !isSolid(mesh)) return;
    const instanced = (mesh as InstancedMesh).isInstancedMesh;
    if (instanced) {
      const im = mesh as InstancedMesh;
      if (im.count === 0) return;
      im.computeBoundingBox();
      box.copy(im.boundingBox as Box3);
    } else {
      mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox as Box3);
    }
    out.push({ mesh, box: box.clone().applyMatrix4(mesh.matrixWorld) });
  });
  return out;
}

const instanceMatrix = new Matrix4();
const world = new Matrix4();
const sphere = new Sphere();

/** Sort the triangles of `mesh` that lie in `region` into their cells. */
function readInto(mesh: Mesh, region: Box3, cells: Map<string, Cell>) {
  const geometry = mesh.geometry;
  const im = mesh as InstancedMesh;
  if (!im.isInstancedMesh) {
    readTriangles(geometry, mesh.matrixWorld, region, cells);
    return;
  }
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const bound = geometry.boundingSphere as Sphere;
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, instanceMatrix);
    world.multiplyMatrices(mesh.matrixWorld, instanceMatrix);
    // Skip instances wholly outside the region before touching triangles.
    sphere.copy(bound).applyMatrix4(world);
    const { x, z } = sphere.center;
    const r = sphere.radius;
    if (
      x + r < region.min.x ||
      x - r > region.max.x ||
      z + r < region.min.z ||
      z - r > region.max.z
    ) {
      continue;
    }
    readTriangles(geometry, world, region, cells);
  }
}

function readTriangles(
  geometry: BufferGeometry,
  matrix: Matrix4,
  region: Box3,
  cells: Map<string, Cell>,
) {
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const count = index ? index.count : pos.count;
  const e = matrix.elements;
  const v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let t = 0; t + 2 < count; t += 3) {
    for (let k = 0; k < 3; k++) {
      const i = index ? index.getX(t + k) : t + k;
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      v[k * 3] = e[0] * px + e[4] * py + e[8] * pz + e[12];
      v[k * 3 + 1] = e[1] * px + e[5] * py + e[9] * pz + e[13];
      v[k * 3 + 2] = e[2] * px + e[6] * py + e[10] * pz + e[14];
    }
    // A triangle belongs to the cell its centre falls in.
    const cx = (v[0] + v[3] + v[6]) / 3;
    const cz = (v[2] + v[5] + v[8]) / 3;
    if (
      cx < region.min.x ||
      cx >= region.max.x ||
      cz < region.min.z ||
      cz >= region.max.z
    ) {
      continue;
    }
    const k = key(Math.floor(cx / CELL), Math.floor(cz / CELL));
    let cell = cells.get(k);
    if (!cell) {
      cell = { tris: [], collider: null };
      cells.set(k, cell);
    }
    for (let n = 0; n < 9; n++) cell.tris.push(v[n]);
  }
}
