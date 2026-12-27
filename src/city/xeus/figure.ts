/**
 * Xeus The Great in the scene: his head turns, he breathes, his cigar
 * smokes, and he lifts his arm. He is painted, not lit, so his colours stay
 * the portrait's; only the hour of the day dims and warms them.
 */
import {
  type BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from "three";
import { getCity } from "../state/store";
import { type SunState, sunAt } from "../world/sun";
import {
  armGeometry,
  bodyGeometry,
  clothGeometry,
  HAND,
  NECK,
  SEATED,
  SHOULDER,
  sceptreGeometry,
  throneGeometry,
} from "./body";
import { EMBER, faceGeometry, headGeometry } from "./head";

const FACE_URL = new URL("./face.webp", import.meta.url).href;

let face: Texture | null = null;
const loadFace = () => {
  if (!face) {
    face = new TextureLoader().load(FACE_URL);
    face.colorSpace = SRGBColorSpace;
    face.anisotropy = 8;
  }
  return face;
};

export type XeusDo = {
  /** Which way to look, against the way he faces: radians left, and up. */
  yaw: number;
  pitch: number;
  /** 0..1: the arm lifted. */
  raise: number;
  /** The cloth: in his hand, or let go this many seconds ago. */
  cloth?: number | "held";
};

const PUFFS = 5;
const WARM = new Color();

export type Xeus = ReturnType<typeof makeXeus>;

export function makeXeus(seated: boolean) {
  const paint = new MeshBasicMaterial({ vertexColors: true });
  const skin = new MeshBasicMaterial({ map: loadFace() });
  const smoke = new MeshBasicMaterial({
    color: "#d9d6d0",
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const made: BufferGeometry[] = [];
  const mesh = (g: BufferGeometry, m = paint) => {
    made.push(g);
    const o = new Mesh(g, m);
    o.castShadow = m !== smoke;
    return o;
  };

  const down = seated ? SEATED : 0;
  const root = new Group();
  root.name = "xeus";
  root.add(mesh(bodyGeometry(seated)));
  if (seated) root.add(mesh(throneGeometry()));

  const head = new Group();
  head.position.y = NECK - down;
  head.add(mesh(faceGeometry(), skin), mesh(headGeometry()));
  const puff = new IcosahedronGeometry(0.03, 1);
  const puffs = Array.from({ length: PUFFS }, () => mesh(puff, smoke));
  head.add(...puffs);

  const arm = new Group();
  arm.position.set(SHOULDER[0], SHOULDER[1] - down, SHOULDER[2]);
  arm.rotation.order = "YXZ";
  const sceptre = mesh(sceptreGeometry());
  sceptre.position.set(...HAND);
  const cloth = mesh(clothGeometry());
  arm.add(mesh(armGeometry()), sceptre);
  root.add(head, arm, cloth);
  cloth.visible = false;

  const sun: SunState = sunAt(12);
  const now = { yaw: 0, pitch: 0, raise: 0 };

  return {
    root,
    update(time: number, dt: number, todo: XeusDo) {
      sunAt(getCity().hour, sun);
      const day = Math.min(1, 0.42 + sun.intensity / 4.4);
      WARM.setRGB(1, 1, 1).lerp(sun.light, 0.3).multiplyScalar(day);
      paint.color.copy(WARM);
      skin.color.copy(WARM);

      const k = 1 - Math.exp(-dt * 3.5);
      now.yaw += (Math.max(-1.05, Math.min(1.05, todo.yaw)) - now.yaw) * k;
      now.pitch += (todo.pitch - now.pitch) * k;
      now.raise += (todo.raise - now.raise) * (1 - Math.exp(-dt * 6));
      const breath = Math.sin(time * 1.5);
      head.rotation.set(
        -now.pitch + 0.012 * breath,
        now.yaw + 0.03 * Math.sin(time * 0.43),
        0.02 * Math.sin(time * 0.31),
        "YXZ",
      );
      head.position.y = NECK - down + 0.003 * breath;
      const r = now.raise;
      arm.rotation.set(-1.75 * r + 0.01 * breath, -0.75 - 0.25 * r, -0.1 * r);
      // Whatever the arm does, the staff stands upright.
      sceptre.rotation.set(1.3 * r, 0, 0);

      const held = todo.cloth === "held";
      const fell = typeof todo.cloth === "number" ? todo.cloth : -1;
      sceptre.visible = !held && !(fell >= 0 && fell < 2.5);
      cloth.visible = held || (fell >= 0 && fell < 1.6);
      if (held) {
        arm.updateMatrix();
        cloth.position.set(HAND[0], HAND[1], HAND[2]).applyMatrix4(arm.matrix);
        cloth.rotation.set(0.05 * Math.sin(time * 2.1), 0, 0.06 * breath);
      } else if (cloth.visible) {
        cloth.position.y -= dt * (0.6 + 1.5 * fell);
        cloth.position.z += dt * 0.7;
        cloth.position.x += dt * 0.5 * Math.sin(fell * 7);
        cloth.rotation.z = 0.7 * Math.sin(fell * 7);
      }

      puffs.forEach((p, i) => {
        const u = (time * 0.22 + i / PUFFS) % 1;
        p.position.set(
          EMBER.x + 0.3 * u + 0.02 * Math.sin(u * 5 + i),
          EMBER.y + 0.01 + 0.34 * u,
          EMBER.z - 0.05 * u,
        );
        // Swells, then thins out to nothing.
        p.scale.setScalar(2.6 * Math.sin(Math.PI * u) * (0.35 + 0.65 * u));
      });
    },
    dispose() {
      for (const g of made) g.dispose();
      for (const m of [paint, skin, smoke]) m.dispose();
    },
  };
}
