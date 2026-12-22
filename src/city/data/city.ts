/**
 * The man-made frame of the city: consular roads, the Aurelian Walls,
 * gardens and the river port. Same frame as layout.ts: metres, origin at the
 * Forum, +x east, +z south.
 */
import type { Pt } from "../lib/geo";

export type Road = {
  id: string;
  latin: string;
  /** From the centre outwards. */
  points: Pt[];
  width: number;
};

export const ROADS: Road[] = [
  {
    id: "lata",
    latin: "Via Lata · Via Flaminia",
    width: 10,
    points: [
      [-200, -200],
      [-320, -700],
      [-420, -1500],
      [-730, -2054],
      [-820, -2800],
      [-900, -3700],
    ],
  },
  {
    id: "appia",
    latin: "Via Appia",
    width: 10,
    points: [
      [224, 880],
      [224, 944],
      [800, 1460],
      [1303, 2109],
      [1700, 2700],
      [2150, 3700],
    ],
  },
  {
    id: "latina",
    latin: "Via Latina",
    width: 8,
    points: [
      [520, 1230],
      [1220, 1998],
      [1800, 2900],
      [2400, 3700],
    ],
  },
  {
    id: "ostiensis",
    latin: "Via Ostiensis",
    width: 9,
    points: [
      [-160, 960],
      [-357, 1832],
      [-520, 2600],
      [-700, 3700],
    ],
  },
  {
    id: "labicana",
    latin: "Via Labicana · Praenestina",
    width: 9,
    points: [
      [710, 230],
      [1500, 180],
      [2507, 111],
      [3300, 200],
      [4200, 320],
    ],
  },
  {
    id: "tiburtina",
    latin: "Clivus Suburanus · Via Tiburtina",
    width: 8,
    points: [
      [300, -330],
      [600, -400],
      [1100, -480],
      [2092, -777],
      [3000, -1100],
      [4100, -1450],
    ],
  },
  {
    id: "nomentana",
    latin: "Alta Semita · Via Nomentana",
    width: 8,
    points: [
      [120, -420],
      [600, -1000],
      [1386, -1832],
      [2000, -2700],
      [2600, -3700],
    ],
  },
  {
    id: "salaria",
    latin: "Via Salaria",
    width: 8,
    points: [
      [520, -1250],
      [888, -1998],
      [1000, -2800],
      [1200, -3700],
    ],
  },
  {
    id: "aurelia",
    latin: "Via Aurelia",
    width: 9,
    points: [
      [-420, 330],
      [-800, 380],
      [-1300, 520],
      [-1892, 888],
      [-2800, 1100],
      [-3900, 1300],
    ],
  },
  {
    id: "recta",
    latin: "Via Recta · Pons Aelius",
    width: 8,
    points: [
      [-330, -900],
      [-1100, -910],
      [-1420, -960],
      [-1560, -1090],
    ],
  },
  {
    id: "portuensis",
    latin: "Via Portuensis",
    width: 8,
    points: [
      [-1000, 560],
      [-1300, 1580],
      [-1600, 2400],
      [-2000, 3700],
    ],
  },
];

/**
 * The Aurelian Walls on land, clockwise from the Porta Flaminia. The stretch
 * along the east bank of the Tiber is generated from the river itself.
 */
export const WALL_EAST: Pt[] = [
  [-730, -2054], // Porta Flaminia
  [-357, -2331],
  [224, -1887], // Porta Pinciana
  [888, -1998], // Porta Salaria
  [1386, -1832], // Porta Nomentana
  [1801, -1665],
  [1884, -1166], // round the Castra Praetoria
  [2092, -777], // Porta Tiburtina
  [2507, 111], // Porta Praenestina
  [2465, 500],
  [1926, 833], // Porta Asinaria
  [1262, 1221], // Porta Metronia
  [1220, 1998], // Porta Latina
  [1303, 2109], // Porta Appia
  [598, 2165], // Porta Ardeatina
  [-357, 1832], // Porta Ostiensis
  [-960, 1790], // to the river
];

/** Across the river: round Trastevere and up the Janiculum. */
export const WALL_TRASTEVERE: Pt[] = [
  [-1300, 1620], // Porta Portuensis
  [-1500, 1300],
  [-1892, 888], // Porta Aurelia, on the Janiculum
  [-1760, 400],
  [-1420, 80], // Porta Septimiana, back to the river
];

/** Where the east-bank wall leaves the river, northwards. */
export const WALL_RIVER_SOUTH_Z = 40;
export const WALL_RIVER_NORTH_Z = -2054;

/** Horti: the great garden estates. Few buildings, many trees. */
export const GARDENS: { latin: string; x: number; z: number; r: number }[] = [
  { latin: "Horti Luculliani", x: -357, z: -2050, r: 380 },
  { latin: "Horti Sallustiani", x: 639, z: -1499, r: 330 },
  { latin: "Horti Maecenatis", x: 1303, z: -277, r: 260 },
  { latin: "Horti Lamiani", x: 1760, z: -111, r: 220 },
  { latin: "Horti Spei Veteris", x: 2300, z: 350, r: 250 },
  { latin: "Horti Caesaris", x: -1250, z: 1150, r: 300 },
];

/** The Emporium: warehouses along the river below the Aventine. */
export const HORREA = { x: -820, z: 1450, r: 380 };

export function gardenFactor(x: number, z: number) {
  let g = 0;
  for (const h of GARDENS) {
    const d = Math.hypot(x - h.x, z - h.z) / h.r;
    g = Math.max(g, 1 - Math.min(1, Math.max(0, (d - 0.6) / 0.4)));
  }
  return g;
}

/**
 * Aqueducts on arches. The channel runs from `rise0` metres above the ground
 * at the first point to `rise1` above it at the last.
 */
export const AQUEDUCTS: {
  id: string;
  latin: string;
  points: Pt[];
  rise0: number;
  rise1: number;
}[] = [
  {
    id: "claudia",
    latin: "Aqua Claudia · Anio Novus",
    points: [
      [4450, 1950],
      [3700, 1300],
      [3000, 620],
      [2507, 111], // over the Porta Maggiore
    ],
    rise0: 30,
    rise1: 24,
  },
  {
    id: "neroniani",
    latin: "Arcus Neroniani",
    points: [
      [2507, 111],
      [2100, 330],
      [1600, 420],
      [1150, 520],
      [790, 560], // to the Temple of Claudius
    ],
    rise0: 24,
    rise1: 12,
  },
];
