/**
 * Helmets, shields and arms of the fighters, by the kind of gladiator, all
 * turned and cut in code. Painted faces are drawn once on a small canvas.
 */
import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  type Material,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { group, piece } from "./performer";
import type { Kind } from "./show";

const metal = (color: string, roughness: number) =>
  new MeshStandardMaterial({ color, metalness: 0.72, roughness, side: 2 });
export const METAL = {
  iron: metal("#a9acab", 0.36),
  bronze: metal("#b8863c", 0.36),
  wood: new MeshStandardMaterial({ color: "#7a5636", roughness: 0.9 }),
  leather: new MeshStandardMaterial({ color: "#4a3020", roughness: 0.75 }),
};
const DARK = new MeshStandardMaterial({ color: "#0d0a08", roughness: 1 });
const PLUME = {
  red: new MeshStandardMaterial({ color: "#8f2419", roughness: 0.95 }),
  blue: new MeshStandardMaterial({ color: "#2c4b69", roughness: 0.95 }),
};
const CORD = new LineBasicMaterial({ color: "#b9a679" });

const DEEP = 1.16;
const turned = (points: [number, number][], segments = 28) =>
  new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    segments,
  );
const plain = (g: BufferGeometry) => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute("uv");
  return flat;
};
/** Many small parts of one stuff, as one mesh. */
const forged = (m: Material, ...parts: BufferGeometry[]) =>
  piece(mergeGeometries(parts.map(plain)), m);

/* ------------------------------------------------------------- helmets */

/** The bowl and cheek pieces, closed all round, down to the chin. */
const BOWL: [number, number][] = [
  [0.112, -0.118],
  [0.117, -0.085],
  [0.121, -0.03],
  [0.121, 0.03],
  [0.113, 0.075],
  [0.092, 0.115],
  [0.056, 0.142],
  [0.001, 0.151],
];
/** How far before the middle the helmet's face is, `x` to the side. */
const faceAt = (x: number) => DEEP * Math.sqrt(0.122 ** 2 - x ** 2);

/** A brim that dips to the neck behind and lifts over the brow. */
function brim(r0: number, r1: number, y: number) {
  const g = turned([
    [r0, y],
    [r1, y - 0.012],
    [r1 + 0.004, y - 0.006],
    [r0, y + 0.008],
  ]);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const r = Math.hypot(x, z);
    const out = (r - r0) / (r1 - r0);
    const front = z / r;
    p.setY(
      i,
      p.getY(i) + out * (front > 0 ? 0.022 * front ** 2 : -0.05 * front ** 2),
    );
  }
  g.computeVertexNormals();
  return g;
}

/** A flat thing standing along the middle of the helmet, front to +z. */
function crest(outline: [number, number][], thick: number) {
  const s = new Shape(outline.map(([z, y]) => new Vector2(z, y)));
  return new ExtrudeGeometry(s, {
    depth: thick,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 1,
  })
    .translate(0, 0, -thick / 2)
    .rotateY(-Math.PI / 2);
}

/** An arc of feathers from the brow to the nape, their ends uneven. */
function feathers(low: number, high: number) {
  const top: [number, number][] = [];
  const foot: [number, number][] = [];
  const N = 34;
  for (let i = 0; i <= N; i++) {
    const a = 0.42 + (i / N) * 2.25;
    const r = high * (0.94 + 0.06 * Math.sin((i / N) * Math.PI));
    const end = r - (i % 2 ? 0.012 : 0);
    top.push([Math.cos(a) * end * 0.95, Math.sin(a) * end]);
    foot.unshift([Math.cos(a) * low * 0.95, Math.sin(a) * low]);
  }
  return crest([...top, ...foot], 0.022);
}

/** The eyes' round grilles, and the dark behind them. */
function grilles(r: number) {
  const bars: BufferGeometry[] = [];
  const holes: BufferGeometry[] = [];
  for (const x of [-0.046, 0.046]) {
    const put = (g: BufferGeometry, out: number) =>
      g
        .rotateY(Math.asin(x / 0.122) * 0.85)
        .translate(x, 0.012, faceAt(x) + out);
    holes.push(
      put(new CylinderGeometry(r, r, 0.01, 18).rotateX(Math.PI / 2), 0),
    );
    bars.push(put(new TorusGeometry(r, 0.0045, 6, 20), 0.004));
    for (const k of [-0.5, 0, 0.5]) {
      const long = 2 * r * Math.sqrt(1 - k * k);
      bars.push(
        put(new BoxGeometry(0.0035, long, 0.004).translate(k * r, 0, 0), 0.006),
        put(new BoxGeometry(long, 0.0035, 0.004).translate(0, k * r, 0), 0.006),
      );
    }
  }
  return { bars, holes };
}

/** Worn on the head, centred on the skull; bare-headed, nothing. */
export function helmet(kind: Kind) {
  if (kind === "retiarius") return null;
  const bowl = turned(BOWL).scale(1, 1, DEEP);
  if (kind === "secutor") {
    // Smooth, with a low fin: nothing for the net to catch, and only two
    // small holes to see by.
    const eyes = [-0.044, 0.044].map((x) =>
      new SphereGeometry(0.017, 12, 8)
        .scale(1, 1, 0.45)
        .translate(x, 0.014, faceAt(x)),
    );
    const rims = [-0.044, 0.044].map((x) =>
      new TorusGeometry(0.019, 0.004, 6, 16)
        .rotateY(x * 7)
        .translate(x, 0.014, faceAt(x) + 0.002),
    );
    const fin: [number, number][] = [];
    for (let i = 0; i <= 14; i++) {
      const a = 0.7 + (i / 14) * 1.9;
      fin.push([Math.cos(a) * 0.17, Math.sin(a) * 0.186]);
    }
    fin.push([-0.1, 0.06], [0.08, 0.06]);
    return group(
      forged(
        METAL.iron,
        bowl,
        ...rims,
        crest(fin, 0.008),
        brim(0.112, 0.15, -0.112).scale(1, 1, 1.05),
        // The seam down the middle of the face.
        new BoxGeometry(0.006, 0.17, 0.008).translate(0, -0.02, faceAt(0)),
      ),
      forged(DARK, ...eyes),
    );
  }
  const { bars, holes } = grilles(0.032);
  const [side, tall, colour] =
    kind === "murmillo"
      ? ([0.205, 0.05, PLUME.red] as const)
      : ([0.185, 0.066, PLUME.blue] as const);
  // The fish's fin of the one, the other's griffin leaning over his brow.
  const keel: [number, number][] =
    kind === "murmillo"
      ? [
          [0.15, 0.085],
          [0.155, 0.15],
          [0.08, 0.2],
          [-0.06, 0.2],
          [-0.15, 0.13],
          [-0.14, 0.06],
        ]
      : [
          [0.125, 0.09],
          [0.15, 0.15],
          [0.2, 0.17],
          [0.205, 0.205],
          [0.15, 0.235],
          [0.05, 0.205],
          [-0.08, 0.18],
          [-0.15, 0.09],
        ];
  return group(
    forged(
      METAL.bronze,
      bowl,
      brim(0.119, side, tall).scale(1, 1, 1.12),
      crest(keel, 0.01),
      ...bars,
      new BoxGeometry(0.007, 0.13, 0.01).translate(0, -0.045, faceAt(0)),
      // The hinge line of the cheek pieces, and studs along the brow.
      ...[-1, 1].flatMap((x) =>
        [0.35, 0.75, 1.15].map((a) =>
          new SphereGeometry(0.006, 6, 4).translate(
            x * 0.123 * Math.sin(a),
            -0.055,
            0.123 * DEEP * Math.cos(a),
          ),
        ),
      ),
    ),
    forged(DARK, ...holes),
    piece(feathers(0.17, 0.262), colour, 0, 0, -0.01),
  );
}

/* ------------------------------------------------------------- shields */

const faces = new Map<Kind, MeshStandardMaterial>();
/** What is painted on a shield, drawn the first time it is carried. */
function painted(kind: Kind) {
  let m = faces.get(kind);
  if (m) return m;
  const [W, H] = [256, kind === "thraex" ? 256 : 420];
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (g) {
    const [field, ink, edge] =
      kind === "murmillo"
        ? ["#8c2519", "#d9ad4f", "#5d150e"]
        : kind === "secutor"
          ? ["#274a63", "#d8cfb6", "#152c3d"]
          : ["#2b5a55", "#dcb75c", "#16322f"];
    g.fillStyle = field;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = edge;
    g.lineWidth = 26;
    g.strokeRect(0, 0, W, H);
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.strokeRect(20, 20, W - 40, H - 40);
    g.fillStyle = ink;
    g.translate(W / 2, H / 2);
    if (kind === "thraex") {
      // A star of sixteen points in a wreath.
      for (let k = 0; k < 16; k++) {
        g.rotate(Math.PI / 8);
        g.beginPath();
        g.moveTo(-9, 34);
        g.lineTo(0, k % 2 ? 68 : 86);
        g.lineTo(9, 34);
        g.fill();
      }
    } else
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        g.save();
        g.scale(sx, sy);
        // Wings spreading from the boss, and a thunderbolt above and below.
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          g.moveTo(26, 14 + k * 3);
          g.quadraticCurveTo(62 + k * 4, 22 + k * 12, 88 - k * 5, 62 + k * 19);
          g.quadraticCurveTo(54 + k, 40 + k * 14, 22, 24 + k * 5);
          g.fill();
        }
        g.beginPath();
        g.moveTo(0, 52);
        g.lineTo(9, 58);
        g.lineTo(3, 100);
        g.lineTo(14, 106);
        g.lineTo(0, 168);
        g.fill();
        g.restore();
      }
    // Knocks and scratches of other fights.
    g.setTransform(1, 0, 0, 1, 0, 0);
    let a = 7;
    const roll = () => {
      a = (a * 16807) % 2147483647;
      return a / 2147483647;
    };
    for (let k = 0; k < 46; k++) {
      g.strokeStyle =
        roll() < 0.5 ? "rgba(30,18,10,.4)" : "rgba(214,190,150,.3)";
      g.lineWidth = 0.8 + roll() * 1.8;
      const [x, y, t] = [roll() * W, roll() * H, roll() * 3];
      const l = 6 + roll() * 26;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l);
      g.stroke();
    }
  }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  m = new MeshStandardMaterial({ map, roughness: 0.62 });
  faces.set(kind, m);
  return m;
}

const BACK = new MeshStandardMaterial({
  color: "#8a6a48",
  roughness: 0.95,
  side: BackSide,
});

/** A board bent round the one who holds it, its face to +z. */
function board(w: number, h: number, bend: number) {
  const curved = (x: number) => -bend * (x / (w / 2)) ** 2;
  const face = new BufferGeometry();
  const [p, uv, ix]: number[][] = [[], [], []];
  const N = 16;
  for (let i = 0; i <= N; i++)
    for (const v of [0, 1]) {
      const x = (i / N - 0.5) * w;
      p.push(x, (v - 0.5) * h, curved(x));
      uv.push(i / N, v);
      if (i < N && v === 0) {
        const k = i * 2;
        ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  face.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  face.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  face.setIndex(ix);
  face.computeVertexNormals();
  // The metal binding all round its edge.
  const rim: BufferGeometry[] = [];
  for (let i = 0; i < N; i++) {
    const [x0, x1] = [(i / N - 0.5) * w, ((i + 1) / N - 0.5) * w];
    const [z0, z1] = [curved(x0), curved(x1)];
    for (const y of [-h / 2, h / 2])
      rim.push(
        new BoxGeometry(Math.hypot(x1 - x0, z1 - z0) + 0.004, 0.018, 0.022)
          .rotateY(-Math.atan2(z1 - z0, x1 - x0))
          .translate((x0 + x1) / 2, y, (z0 + z1) / 2),
      );
  }
  for (const x of [-w / 2, w / 2])
    rim.push(new BoxGeometry(0.018, h, 0.022).translate(x, 0, curved(x)));
  return { face, rim };
}

/** On the left arm, its face to +z. */
export function shield(kind: Kind) {
  if (kind === "retiarius") {
    // The net, gathered in the hand and hanging open below it.
    const [R, N] = [9, 14];
    const at = (r: number, k: number) => {
      const t = r / R;
      const a = ((k + (r % 2) / 2) / N) * Math.PI * 2;
      const out = 0.02 + 0.15 * t ** 0.7 * (1 + 0.25 * Math.sin(a * 3));
      return [
        Math.cos(a) * out,
        0.03 - 0.72 * t + 0.03 * Math.sin(a * 2),
        Math.sin(a) * out * 0.75,
      ];
    };
    const lines: number[] = [];
    for (let r = 0; r < R; r++)
      for (let k = 0; k < N; k++)
        lines.push(
          ...at(r, k),
          ...at(r + 1, k),
          ...at(r, k),
          ...at(r + 1, r % 2 ? k + 1 : k - 1),
        );
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(lines), 3));
    // Lead weights along its edge.
    const leads = Array.from({ length: N }, (_, k) => {
      const [x, y, z] = at(R, k);
      return new SphereGeometry(0.011, 6, 4).translate(x, y, z);
    });
    return group(new LineSegments(g, CORD), forged(METAL.iron, ...leads));
  }
  const small = kind === "thraex";
  const { face, rim } = small ? board(0.52, 0.54, 0.05) : board(0.66, 1, 0.15);
  const boss = small
    ? [new SphereGeometry(0.06, 16, 8, 0, Math.PI * 2, 0, 1.6)]
    : [
        new SphereGeometry(0.082, 18, 8, 0, Math.PI * 2, 0, 1.6),
        new CylinderGeometry(0.105, 0.105, 0.008, 18),
      ];
  return group(
    piece(face, painted(kind)),
    piece(face, BACK),
    forged(
      kind === "secutor" ? METAL.iron : METAL.bronze,
      ...rim,
      ...boss.map((g) => g.rotateX(Math.PI / 2).translate(0, 0, 0.004)),
    ),
  );
}
/** How far before the hand each is held. */
export const HELD: Record<Kind, number> = {
  murmillo: 0.17,
  secutor: 0.17,
  thraex: 0.13,
  retiarius: 0,
};

/* ---------------------------------------------------------------- arms */

/** A blade along +z from `from`, ridged down its middle, brought to a point;
 * `hook` bends its end up. */
function blade(from: number, long: number, wide: number, hook = 0) {
  const N = 10;
  const p: number[] = [];
  const ix: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = (wide / 2) * (t < 0.78 ? 1 - 0.12 * t : (1 - t) / 0.24);
    const y = hook * Math.max(0, t - 0.45) ** 1.5;
    const z = from + long * t;
    p.push(0, y + w, z, 0.005, y, z, 0, y - w, z, -0.005, y, z);
    if (i < N)
      for (let k = 0; k < 4; k++) {
        const a = i * 4 + k;
        const b = i * 4 + ((k + 1) % 4);
        ix.push(a, b, a + 4, b, b + 4, a + 4);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(ix);
  // Each side of the ridge flat, so that they take the light apart.
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** In the hand, the blade runs along +z. */
export function weapon(kind: Kind) {
  const along = (r0: number, r1: number, l: number) =>
    new CylinderGeometry(r0, r1, l, 8).rotateX(Math.PI / 2);
  if (kind === "retiarius")
    return group(
      piece(along(0.015, 0.017, 1.9), METAL.wood, 0, 0, 0.25),
      forged(
        METAL.iron,
        along(0.022, 0.018, 0.12).translate(0, 0, 1.17),
        new BoxGeometry(0.2, 0.016, 0.022).translate(0, 0, 1.22),
        ...[-0.093, 0, 0.093].flatMap((x) => [
          along(0.006, 0.008, 0.2).translate(x, 0, 1.32),
          // A barb on each.
          new CylinderGeometry(0, 0.018, 0.07, 4)
            .scale(1, 1, 0.4)
            .rotateX(Math.PI / 2)
            .translate(x, 0, 1.45),
        ]),
      ),
      forged(
        METAL.leather,
        along(0.021, 0.021, 0.16),
        along(0.021, 0.021, 0.12).translate(0, 0, 0.5),
      ),
    );
  const hook = kind === "thraex" ? 0.42 : 0;
  return group(
    piece(blade(0.07, hook ? 0.44 : 0.52, 0.05, hook), METAL.iron),
    forged(
      METAL.bronze,
      new BoxGeometry(0.028, 0.085, 0.022).translate(0, 0, 0.065),
      new SphereGeometry(0.023, 10, 8).translate(0, 0, -0.075),
    ),
    piece(along(0.015, 0.017, 0.13), METAL.leather),
  );
}

/** The plate on the net man's left shoulder, standing up beside his neck; in
 * the frame of an arm held straight out to +x. */
export function shoulderPlate() {
  const g = new CylinderGeometry(0.088, 0.102, 0.24, 14, 4, true, -1.25, 2.5);
  // Its axis along the arm, the open side below; flared towards the neck.
  g.rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const inner = Math.max(0, -p.getX(i) - 0.02) / 0.1;
    p.setY(i, p.getY(i) + 0.05 * inner ** 2);
  }
  g.computeVertexNormals();
  return piece(g, METAL.bronze);
}
