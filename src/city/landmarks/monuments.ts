/**
 * Domes, tombs, baths, camps and platforms: the Pantheon, the mausolea of
 * Augustus and Hadrian, the Baths of Caracalla and Diocletian, the Castra
 * Praetoria, the Temple of Claudius and the Temple of Venus and Rome.
 */
import type { Builder, MaterialKey } from "../kit/builder";
import {
  arcadeAlong,
  dome,
  gable,
  grove,
  portico,
  quadriporticus,
  temple,
  vault,
} from "../kit/parts";
import { T } from "../kit/templates";
import { mulberry32 } from "../lib/geo";

/* ---------------------------------------------------------------- Pantheon */

export function pantheon(b: Builder) {
  const cz = -37; // centre of the rotunda
  // Drum, stepped rings and the dome of gilded bronze tiles, 43 m high.
  b.cyl("stucco", 0, 0, cz, 28, 30, 48);
  b.cyl("stucco", 0, 30, cz, 27, 2, 48);
  b.cyl("stucco", 0, 32, cz, 25.5, 2, 48);
  dome(b, "gilt", 0, 31, cz, 25, 0.42);
  b.add("dark", T.disc(24), 0, 41.6, cz, 0, 4.5, 1, 4.5); // the oculus
  // The block joining drum and porch, with its own pediment.
  b.box("stucco", 0, 0, cz - 30, 34, 30, 8);
  gable(b, "bronze", 0, 30, cz - 30, 34, 8, 5);
  // Porch: sixteen granite columns, eight across.
  b.at(0, 0, cz - 42, 0, () =>
    temple(b, {
      w: 34,
      d: 16,
      podium: 1.5,
      colH: 14.2,
      front: 8,
      rows: 3,
      shaft: "granite",
      roof: "bronze",
    }),
  );
  b.box("paving", 0, 0, -105, 70, 0.2, 30);
  // The Baths of Agrippa behind.
  b.box("stucco", 0, 0, 55, 110, 16, 90);
  b.box("roof", 0, 16, 55, 111, 0.6, 91);
  b.cyl("stucco", 0, 0, 40, 13, 22, 32);
  dome(b, "stucco", 0, 22, 40, 13, 0.7);
}

/* ------------------------------------------------------------------ tombs */

export function mausoleumOfAugustus(b: Builder) {
  b.cyl("travertine", 0, 0, 0, 44, 12, 48);
  // Earth mound planted with cypresses, a drum and the emperor's statue.
  b.cyl("garden", 0, 12, 0, 40, 14, 40, 0.35);
  b.cyl("travertine", 0, 26, 0, 13, 10, 32);
  b.box("gilt", 0, 36, 0, 2.5, 5, 2.5);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    b.add(
      "foliage",
      T.cone(6),
      Math.cos(a) * 32,
      12,
      Math.sin(a) * 32,
      0,
      1.6,
      13,
      1.6,
    );
  }
  // Two red granite obelisks at the entrance, facing south.
  for (const x of [-12, 12]) {
    b.box("marble", x, 0, 52, 3, 2.5, 3);
    b.add("redGranite", T.cyl(4, 0.65), x, 2.5, 52, Math.PI / 4, 1.2, 14, 1.2);
  }
}

export function mausoleumOfHadrian(b: Builder) {
  b.box("marble", 0, 0, 0, 86, 12, 86);
  b.cyl("marble", 0, 12, 0, 32, 21, 48);
  b.cyl("marble", 0, 33, 0, 33, 1.2, 48);
  b.cyl("garden", 0, 33, 0, 30, 2, 40, 0.7);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.add(
      "foliage",
      T.cone(6),
      Math.cos(a) * 24,
      33,
      Math.sin(a) * 24,
      0,
      1.5,
      11,
      1.5,
    );
  }
  b.cyl("marble", 0, 33, 0, 12, 14, 32);
  // Quadriga in gilded bronze.
  b.box("gilt", 0, 47, 0, 4, 4, 6);
}

/* ------------------------------------------------------------------ baths */

type ThermaeOpts = {
  /** Enclosure, and the central bath block within it. */
  encW: number;
  encD: number;
  blockW: number;
  blockD: number;
  h: number;
  mat: MaterialKey;
};

/**
 * Imperial baths: a walled garden precinct, and in it the bath block with
 * its open-air pool, its vaulted cold hall and the domed hot room.
 */
function thermae(b: Builder, o: ThermaeOpts) {
  const { encW: W, encD: D, blockW: bw, blockD: bd, h, mat } = o;
  // Enclosure ranges.
  for (const s of [-1, 1]) {
    b.box(mat, 0, 0, s * (D / 2 - 6), W, 11, 12);
    b.box("roof", 0, 11, s * (D / 2 - 6), W + 1, 0.5, 13);
    b.box(mat, s * (W / 2 - 6), 0, 0, 12, 11, D - 24);
    b.box("roof", s * (W / 2 - 6), 11, 0, 13, 0.5, D - 24);
    // Great exedrae on the sides.
    b.cyl(mat, s * (W / 2 - 8), 0, 0, 26, 15, 32);
    dome(b, "stucco", s * (W / 2 - 8), 15, 0, 26, 0.35);
  }
  b.box("garden", 0, 0, 0, W - 24, 0.2, D - 24);

  const bz = -D * 0.1;
  // South part of the block: the bathing halls.
  b.box(mat, 0, 0, bz + bd * 0.2, bw, h * 0.55, bd * 0.6);
  b.box("roof", 0, h * 0.55, bz + bd * 0.2, bw + 0.6, 0.5, bd * 0.6 + 0.6);
  // North part: two palaestrae wings round the open-air pool.
  for (const s of [-1, 1]) {
    b.box(mat, s * bw * 0.33, 0, bz - bd * 0.3, bw * 0.34, h * 0.45, bd * 0.4);
    b.box(
      "roof",
      s * bw * 0.33,
      h * 0.45,
      bz - bd * 0.3,
      bw * 0.34 + 0.6,
      0.5,
      bd * 0.4 + 0.6,
    );
  }
  b.box("paving", 0, 0, bz - bd * 0.3, bw * 0.32, 0.3, bd * 0.4);
  b.box("water", 0, 0.3, bz - bd * 0.3, bw * 0.28, 0.2, bd * 0.34);
  // Frigidarium: the tall cross-vaulted hall in the middle.
  const fw = bw * 0.3;
  b.box(mat, 0, 0, bz + bd * 0.05, fw, h * 0.85, bd * 0.45);
  for (const k of [-1, 0, 1]) {
    vault(
      b,
      "roof",
      (k * fw) / 3,
      h * 0.85,
      bz + bd * 0.05,
      bd * 0.45,
      fw / 3,
      Math.PI / 2,
    );
  }
  // Caldarium: drum and dome bulging out to catch the afternoon sun.
  const cr = bd * 0.22;
  const cz = bz + bd / 2 + cr * 0.4;
  b.cyl(mat, 0, 0, cz, cr, h * 0.9, 40);
  dome(b, "stucco", 0, h * 0.9, cz, cr, 0.75);
}

export function caracalla(b: Builder) {
  thermae(b, {
    encW: 330,
    encD: 320,
    blockW: 214,
    blockD: 110,
    h: 38,
    mat: "brick",
  });
}

export function diocletian(b: Builder) {
  thermae(b, {
    encW: 356,
    encD: 370,
    blockW: 240,
    blockD: 150,
    h: 40,
    mat: "brick",
  });
}

/* ---------------------------------------------------------- Castra Praetoria */

export function castra(b: Builder) {
  const W = 430;
  const D = 370;
  // Walls with a gate in the middle of each side.
  for (const s of [-1, 1]) {
    for (const half of [-1, 1]) {
      b.box(
        "brick",
        (half * (W / 2 + 7)) / 2,
        0,
        (s * D) / 2,
        W / 2 - 7,
        10,
        3,
      );
      b.box(
        "brick",
        (s * W) / 2,
        0,
        (half * (D / 2 + 7)) / 2,
        3,
        10,
        D / 2 - 7,
      );
    }
    for (const t of [-8, 8]) {
      b.box("brick", t, 0, (s * D) / 2, 6, 14, 6);
      b.box("brick", (s * W) / 2, 0, t, 6, 14, 6);
    }
  }
  // Rows of barracks round the headquarters.
  for (let x = -W / 2 + 20; x <= W / 2 - 20; x += 22) {
    for (const z of [-130, -65, 65, 130]) {
      if (Math.abs(x) < 50 && Math.abs(z) < 70) continue;
      b.box("brick", x, 0, z, 10, 7, 54);
      gable(b, "roof", x, 7, z, 10.5, 54.5, 2.5, 0, "brick");
    }
  }
  b.at(0, 0, 0, 0, () => {
    quadriporticus(b, {
      w: 90,
      d: 70,
      depth: 6,
      h: 7,
      floor: "paving",
      mat: "travertine",
    });
  });
}

/* ------------------------------------------------------ Temple of Claudius */

export function claudius(b: Builder) {
  const W = 190;
  const D = 170;
  const H = 10;
  // The great terrace, arcaded all round.
  b.box("travertine", 0, 0, 0, W - 4, H, D - 4);
  arcadeAlong(b, {
    path: [
      [-W / 2, -D / 2],
      [W / 2, -D / 2],
      [W / 2, D / 2],
      [-W / 2, D / 2],
    ],
    closed: true,
    offset: 0,
    spacing: 6,
    depth: 3,
    storeys: [{ h: H, openW: 3.6, openH: 7 }],
  });
  b.box("garden", 0, H, 0, W - 6, 0.3, D - 6);
  b.at(0, H, 0, 0, () => {
    temple(b, {
      w: 22,
      d: 40,
      podium: 3,
      colH: 14,
      front: 6,
      peripteral: true,
      side: 9,
    });
    const rng = mulberry32(54);
    for (const [x, z] of [
      [-55, -45],
      [55, -45],
      [-55, 45],
      [55, 45],
    ]) {
      grove(b, rng, x, z, 25, 7);
    }
  });
}

/* ------------------------------------------------ Temple of Venus and Rome */

export function venusRoma(b: Builder) {
  b.box("travertine", 0, 0, 0, 150, 5, 100);
  b.at(0, 5, 0, 0, () => {
    for (const z of [-46, 46]) {
      portico(b, {
        x0: z < 0 ? -70 : 70,
        z0: z,
        x1: z < 0 ? 70 : -70,
        z1: z,
        depth: 8,
        h: 10,
        shaft: "granite",
      });
    }
    // The largest temple in Rome: two cellae back to back, gilded roof.
    b.at(0, 0, 0, Math.PI / 2, () =>
      temple(b, {
        w: 52,
        d: 108,
        podium: 3,
        colH: 17,
        front: 10,
        peripteral: true,
        side: 20,
        doubleFront: true,
        roof: "gilt",
      }),
    );
  });
}
