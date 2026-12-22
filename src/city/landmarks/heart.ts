/**
 * The heart of the city: the Roman Forum, the Imperial Fora, the Capitol and
 * the imperial palaces on the Palatine.
 *
 * Each builds in its footprint's frame: u (local x) runs along the long axis,
 * v (local z) across it. See data/footprints.ts.
 */
import type { Builder } from "../kit/builder";
import {
  arc,
  arcadeAlong,
  basilica,
  colonnade,
  column,
  dome,
  FACE,
  gable,
  grove,
  portico,
  quadriporticus,
  type TempleOpts,
  temple,
  tholos,
  triumphalArch,
  vault,
} from "../kit/parts";
import { mulberry32 } from "../lib/geo";

/* ------------------------------------------------------------ the Forum */

/**
 * Forum frame: u from the Capitoline (-240) to the Velia (+240); v positive
 * towards the Palatine.
 */
export function forum(b: Builder) {
  // The square and the Sacred Way.
  b.box("paving", -100, 0, 0, 140, 0.25, 56);
  b.box("paving", 40, 0, 10, 300, 0.2, 10);

  // Basilicas on the long sides, colonnades facing the square.
  b.at(-105, 0, 48, 0, () =>
    basilica(b, { w: 100, d: 45, h: 22, frontColumns: 16 }),
  );
  b.at(-70, 0, -45, Math.PI, () =>
    basilica(b, { w: 95, d: 30, h: 20, frontColumns: 14 }),
  );

  // The Senate house.
  b.at(-135, 0, -45, Math.PI, () => {
    b.box("brick", 0, 0, 0, 18, 21, 27);
    gable(b, "roof", 0, 21, 0, 18.5, 27.5, 4.5, 0, "brick");
    b.box("bronze", 0, 0, -13.6, 4, 7, 0.4);
  });

  // The Rostra, and Diocletian's seven honorific columns.
  b.box("marble", -160, 0, 0, 24, 3.5, 12);
  for (let i = 0; i < 7; i++) {
    const u = -150 + i * 14;
    column(b, "marble", u, 0, 20, 14, 0.7, "redGranite");
    b.box("gilt", u, 14, 20, 1, 2.2, 1);
  }

  // Temples at the Capitoline end, facing down the Forum.
  b.at(-190, 0, 22, FACE.east, () =>
    temple(b, {
      w: 22,
      d: 40,
      podium: 9,
      colH: 11,
      front: 6,
      rows: 2,
      shaft: "granite",
    }),
  );
  b.at(-205, 0, -5, FACE.east, () =>
    temple(b, { w: 22, d: 33, podium: 4, colH: 15, front: 6, rows: 2 }),
  );
  b.at(-210, 0, -34, FACE.east, () =>
    temple(b, { w: 30, d: 24, podium: 5, colH: 14, front: 6, rows: 1 }),
  );
  b.at(-165, 0, -26, Math.PI / 2, () =>
    triumphalArch(b, { w: 23, h: 21, d: 11, triple: true }),
  );

  // Castor and Pollux; the Deified Julius; Vesta and her house.
  b.at(-50, 0, 40, FACE.north, () =>
    temple(b, {
      w: 32,
      d: 40,
      podium: 7,
      colH: 15,
      front: 8,
      peripteral: true,
      side: 11,
    }),
  );
  b.at(-25, 0, 0, FACE.west, () =>
    temple(b, { w: 26, d: 30, podium: 5.5, colH: 12, front: 6, rows: 2 }),
  );
  b.at(5, 0, 32, 0, () => tholos(b, { r: 7, podium: 3, colH: 10, n: 20 }));
  b.box("tufa", -8, 0, 15, 22, 8, 14); // the Regia
  b.at(45, 0, 50, 0, () => {
    quadriporticus(b, { w: 70, d: 32, depth: 5, h: 7, floor: "garden" });
    b.box("water", 0, 0.25, 0, 24, 0.3, 6);
    for (const s of [-1, 1]) {
      b.box("stucco", 0, 0, s * 19, 76, 12, 6);
      b.box("roof", 0, 12, s * 19, 77, 0.5, 7);
    }
  });

  // Antoninus and Faustina; the round Temple of Romulus.
  b.at(-5, 0, -40, FACE.south, () =>
    temple(b, {
      w: 22,
      d: 36,
      podium: 5,
      colH: 17,
      front: 6,
      rows: 2,
      shaft: "granite",
    }),
  );
  b.cyl("brick", 25, 0, -35, 8, 12, 24);
  dome(b, "bronze", 25, 12, -35, 8, 0.6);

  // The Basilica of Maxentius, finished by Constantine: three vast vaults.
  b.at(188, 0, -29, -0.41, () => {
    b.box("brick", 0, 0, 0, 100, 24, 65);
    b.box("brick", 0, 0, 0, 100, 35, 25);
    for (const dx of [-33, 0, 33]) vault(b, "roof", dx, 35, 0, 33, 25);
    for (const dx of [-33, 0, 33]) {
      for (const s of [-1, 1])
        vault(b, "roof", dx, 24, s * 20, 20, 30, Math.PI / 2);
    }
    b.cyl("brick", -50, 0, 0, 10, 30, 16);
    dome(b, "roof", -50, 30, 0, 10, 0.6);
  });

  // The Arch of Titus on the Sacred Way.
  b.at(150, 0, 12, Math.PI / 2, () =>
    triumphalArch(b, { w: 13.5, h: 15.4, d: 4.8 }),
  );
}

/* ------------------------------------------------------- the Imperial Fora */

type PlazaOpts = {
  u: number;
  v: number;
  w: number;
  l: number;
  h?: number;
  depth?: number;
  backWall?: number;
  floor?: "paving" | "garden";
  /** Temple at the far (-v) end, facing down the plaza. */
  temple?: TempleOpts;
};

/** A walled, colonnaded plaza running along v, its temple at the -v end. */
function plaza(b: Builder, o: PlazaOpts) {
  const depth = o.depth ?? 8;
  const h = o.h ?? 11;
  b.at(o.u, 0, o.v, 0, () => {
    b.box(o.floor ?? "paving", 0, 0, 0, o.w, 0.25, o.l);
    b.box("tufa", -o.w / 2, 0, 0, 2, h * 1.3, o.l);
    b.box("tufa", o.w / 2, 0, 0, 2, h * 1.3, o.l);
    b.box("tufa", 0, 0, -o.l / 2, o.w, o.backWall ?? h * 1.3, 2);
    portico(b, {
      x0: -o.w / 2 + depth,
      z0: -o.l / 2 + 2,
      x1: -o.w / 2 + depth,
      z1: o.l / 2,
      depth,
      h,
      side: -1,
    });
    portico(b, {
      x0: o.w / 2 - depth,
      z0: -o.l / 2 + 2,
      x1: o.w / 2 - depth,
      z1: o.l / 2,
      depth,
      h,
    });
    const t = o.temple;
    if (t) b.at(0, 0, -o.l / 2 + t.d / 2 + 6, FACE.south, () => temple(b, t));
  });
}

/** Fora frame: u from west to east, v positive towards the Forum. */
export function fora(b: Builder) {
  // Trajan: the plaza, the Basilica Ulpia, the Column, his temple.
  plaza(b, { u: -130, v: 72, w: 115, l: 96 });
  b.at(-130, 0, 4, Math.PI, () =>
    basilica(b, { w: 120, d: 40, h: 25, frontColumns: 18 }),
  );
  b.box("marble", -130, 0, -35, 5.5, 6, 5.5);
  b.cyl("marble", -130, 6, -35, 1.85, 29.8, 16);
  b.box("marble", -130, 35.8, -35, 4, 1, 4);
  b.cyl("gilt", -130, 36.8, -35, 0.8, 4, 8);
  for (const s of [-1, 1]) {
    b.box("stucco", -130 + s * 22, 0, -35, 20, 18, 26);
    b.box("roof", -130 + s * 22, 18, -35, 21, 0.5, 27);
  }
  b.at(-130, 0, -88, FACE.south, () =>
    temple(b, {
      w: 36,
      d: 44,
      podium: 4,
      colH: 18,
      front: 8,
      peripteral: true,
      side: 9,
    }),
  );
  // Trajan's Markets: brick terraces in a hemicycle.
  b.at(-188, 0, 72, Math.PI, () => {
    b.sweep("brick", arc(20, -Math.PI / 2, Math.PI / 2, 18), false, [
      [0, 0],
      [0, 12],
      [7, 12],
      [7, 20],
      [14, 20],
      [14, 27],
      [20, 27],
      [20, 0],
    ]);
  });

  // Caesar, Augustus, Nerva and the Temple of Peace.
  plaza(b, {
    u: -40,
    v: 20,
    w: 45,
    l: 150,
    temple: {
      w: 22,
      d: 32,
      podium: 5,
      colH: 15,
      front: 8,
      peripteral: true,
      side: 9,
    },
  });
  plaza(b, {
    u: 32,
    v: 10,
    w: 80,
    l: 125,
    backWall: 33,
    temple: {
      w: 36,
      d: 46,
      podium: 3.5,
      colH: 17.7,
      front: 8,
      peripteral: true,
      side: 8,
    },
  });
  for (const s of [-1, 1]) {
    b.cyl("travertine", 32 + s * 46, 0, 0, 18, 14, 24);
  }
  plaza(b, {
    u: 95,
    v: 10,
    w: 40,
    l: 130,
    h: 9,
    temple: { w: 20, d: 30, podium: 4, colH: 14, front: 6, rows: 2 },
  });
  plaza(b, {
    u: 155,
    v: 10,
    w: 70,
    l: 150,
    floor: "garden",
    temple: { w: 30, d: 24, podium: 3, colH: 13, front: 6, rows: 1 },
  });
  for (const s of [-1, 1]) b.box("water", 155 + s * 12, 0.25, 30, 4, 0.3, 90);
}

/* ------------------------------------------------------------ the Capitol */

/** Capitol frame: v positive towards the south-west. */
export function capitolium(b: Builder) {
  b.box("paving", 0, 0, 20, 160, 0.3, 120);
  // Jupiter Best and Greatest, with Juno and Minerva: gilded roof.
  b.at(-10, 0, 25, Math.PI, () => {
    quadriporticus(b, { w: 120, d: 110, depth: 6, h: 8, open: "front" });
  });
  b.at(-10, 0, 25, FACE.south, () =>
    temple(b, {
      w: 53,
      d: 62,
      podium: 5,
      colH: 18,
      front: 6,
      peripteral: true,
      side: 6,
      roof: "gilt",
    }),
  );
  // Juno Moneta on the Arx.
  b.at(-10, 0, -62, FACE.south, () =>
    temple(b, { w: 18, d: 30, podium: 3, colH: 11, front: 4, rows: 2 }),
  );
  // The Tabularium, its arcade looking down on the Forum.
  b.box("tufa", 88, 0, -10, 18, 20, 72);
  arcadeAlong(b, {
    path: [
      [97, -46],
      [97, 26],
    ],
    closed: false,
    offset: 0,
    ref: () => [0, 0],
    bays: 11,
    depth: 2,
    storeys: [{ h: 10, openW: 3.5, openH: 7.5 }],
  });
}

/* --------------------------------------------------------- the Palatine */

/** Palatine frame: +v towards the Circus Maximus, -v towards the Forum. */
export function palatine(b: Builder) {
  const rng = mulberry32(753);

  // Domus Flavia: throne room, peristyle with its fountain, banqueting hall.
  b.box("stucco", -40, 0, -105, 46, 30, 34);
  gable(b, "roof", -40, 30, -105, 46.5, 34.5, 6, Math.PI / 2, "stucco");
  for (const s of [-1, 1]) {
    b.box("stucco", -40 + s * 34, 0, -105, 20, 22, 34);
    b.box("roof", -40 + s * 34, 22, -105, 21, 0.5, 35);
  }
  b.at(-40, 0, -50, 0, () => {
    quadriporticus(b, { w: 70, d: 60, depth: 6, h: 9, floor: "garden" });
    b.cyl("water", 0, 0.2, 0, 10, 0.4, 8);
  });
  b.box("stucco", -40, 0, 0, 40, 24, 32);
  gable(b, "roof", -40, 24, 0, 40.5, 32.5, 5, Math.PI / 2, "stucco");

  // Domus Augustana: the emperor's own house round two courts.
  b.at(50, 0, -60, 0, () => {
    quadriporticus(b, { w: 60, d: 70, depth: 6, h: 8, floor: "paving" });
    b.box("water", 0, 0.2, 0, 30, 0.4, 36);
  });
  b.box("stucco", 50, 0, -5, 70, 16, 30);
  b.box("roof", 50, 16, -5, 71, 0.5, 31);
  b.box("stucco", 50, 0, 40, 80, 22, 50);
  b.box("roof", 50, 22, 40, 81, 0.5, 51);

  // The garden stadium.
  b.at(135, 0, 0, 0, () => {
    quadriporticus(b, { w: 50, d: 160, depth: 6, h: 9, floor: "garden" });
    grove(b, rng, 0, -40, 15, 4);
    grove(b, rng, 0, 40, 15, 4);
  });

  // Severan wing on huge arched substructures, over the Circus.
  b.box("brick", 180, 0, 80, 60, 28, 80);
  b.box("roof", 180, 28, 80, 61, 0.5, 81);
  // The Septizodium: a three-storey screen of columns facing the Appian Way.
  b.box("marble", 180, 0, 140, 64, 33, 3);
  for (let t = 0; t < 3; t++) {
    colonnade(
      b,
      "marble",
      150,
      136,
      210,
      136,
      t * 11,
      10,
      0.5,
      13,
      "redGranite",
    );
    b.box("marble", 180, t * 11 + 10, 136.5, 64, 1, 3);
  }

  // Domus Tiberiana, its arcades facing the Forum.
  b.box("stucco", -150, 0, -95, 100, 20, 70);
  b.box("roof", -150, 20, -95, 101, 0.5, 71);
  arcadeAlong(b, {
    path: [
      [-200, -131],
      [-100, -131],
    ],
    closed: false,
    offset: 0,
    ref: () => [-150, 0],
    spacing: 6,
    depth: 3,
    mat: "brick",
    storeys: [
      { h: 10, openW: 3.6, openH: 7.5 },
      { h: 10, openW: 3.6, openH: 7.5 },
    ],
  });

  // Apollo, and the Great Mother; the house of Augustus.
  b.at(-120, 0, 40, FACE.south, () =>
    temple(b, {
      w: 24,
      d: 44,
      podium: 4,
      colH: 14,
      front: 6,
      peripteral: true,
      side: 9,
    }),
  );
  b.at(-185, 0, -10, FACE.west, () =>
    temple(b, { w: 18, d: 32, podium: 5, colH: 12, front: 6, rows: 2 }),
  );
  b.box("stucco", -160, 0, 95, 50, 8, 40);
  b.box("roof", -160, 8, 95, 51, 0.5, 41);

  grove(b, rng, -90, 110, 30, 9);
  grove(b, rng, 100, -125, 20, 6);
  grove(b, rng, -60, 60, 18, 5);
}
