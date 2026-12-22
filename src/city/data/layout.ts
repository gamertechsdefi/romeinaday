/**
 * The shape of the land under Rome, c. AD 320.
 *
 * Units are metres. The origin is the Forum Romanum; +x is east, +z is south
 * (so north is -z, as three.js cameras face by default). Positions are taken
 * from real latitude/longitude and simplified.
 */

export type Hill = {
  id: string;
  latin: string;
  english: string;
  /** Centre of the hill. */
  x: number;
  z: number;
  /** Height above the valley floor. */
  height: number;
  /** Half-extent along the hill's long axis and across it. */
  rx: number;
  rz: number;
  /** Rotation of the long axis, radians, measured from +x towards +z. */
  rot: number;
  /** One of the canonical seven hills. */
  seven: boolean;
};

export const HILLS: Hill[] = [
  {
    id: "capitoline",
    latin: "Capitolium",
    english: "Capitoline",
    x: -210,
    z: -90,
    height: 34,
    rx: 160,
    rz: 110,
    rot: 0.5,
    seven: true,
  },
  {
    id: "palatine",
    latin: "Palatium",
    english: "Palatine",
    x: 180,
    z: 370,
    height: 33,
    rx: 240,
    rz: 190,
    rot: 0.6,
    seven: true,
  },
  {
    id: "aventine",
    latin: "Aventinus",
    english: "Aventine",
    x: -400,
    z: 1060,
    height: 30,
    rx: 360,
    rz: 290,
    rot: 0.4,
    seven: true,
  },
  {
    id: "caelian",
    latin: "Caelius",
    english: "Caelian",
    x: 900,
    z: 720,
    height: 28,
    rx: 500,
    rz: 220,
    rot: -0.15,
    seven: true,
  },
  {
    id: "esquiline",
    latin: "Esquilinus",
    english: "Esquiline",
    x: 1350,
    z: -250,
    height: 36,
    rx: 600,
    rz: 380,
    rot: -0.3,
    seven: true,
  },
  {
    id: "viminal",
    latin: "Viminalis",
    english: "Viminal",
    x: 1000,
    z: -800,
    height: 38,
    rx: 500,
    rz: 170,
    rot: -0.75,
    seven: true,
  },
  {
    id: "quirinal",
    latin: "Quirinalis",
    english: "Quirinal",
    x: 400,
    z: -1000,
    height: 40,
    rx: 800,
    rz: 220,
    rot: -0.88,
    seven: true,
  },
  {
    id: "pincian",
    latin: "Collis Hortulorum",
    english: "Pincian",
    x: -350,
    z: -2100,
    height: 42,
    rx: 550,
    rz: 350,
    rot: 0,
    seven: false,
  },
  {
    id: "janiculum",
    latin: "Ianiculum",
    english: "Janiculum",
    x: -1900,
    z: 250,
    height: 70,
    rx: 350,
    rz: 1300,
    rot: 0.15,
    seven: false,
  },
  {
    id: "vatican",
    latin: "Mons Vaticanus",
    english: "Vatican",
    x: -2500,
    z: -1500,
    height: 45,
    rx: 600,
    rz: 500,
    rot: 0,
    seven: false,
  },
];

/**
 * Centre line of the Tiber, north to south, as [x, z]. Traced along the
 * modern bridges, which mostly stand where the ancient ones did.
 */
export const TIBER_POINTS: [number, number][] = [
  [-1000, -3600],
  [-1150, -2700],
  [-1104, -2054], // Ponte Margherita
  [-960, -1500],
  [-1087, -1210], // Ponte Umberto
  [-1350, -1080],
  [-1569, -1021], // Pons Aelius, under Hadrian's mausoleum
  [-1668, -855],
  [-1502, -411], // Ponte Mazzini
  [-1228, 22], // Pons Agrippae (Ponte Sisto)
  [-896, 111],
  [-647, 211], // Insula Tiberina
  [-520, 360],
  [-610, 760],
  [-880, 1432], // Pons Sublicius
  [-1170, 1632],
  [-1120, 1950],
  [-1300, 2500],
  [-1500, 3200],
  [-1300, 3900],
];

export const TIBER_WIDTH = 110;
export const WATER_LEVEL = 0;

/** Side of the square of land that is modelled. */
export const WORLD_SIZE = 9000;

/** Where the camera starts: south-west of the Forum, high, looking north-east. */
export const INITIAL_VIEW = {
  position: [-2100, 1250, 2700] as [number, number, number],
  target: [0, 20, 0] as [number, number, number],
};
