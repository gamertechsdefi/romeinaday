/**
 * Ground kept clear of ordinary houses for the great monuments (Phase 3).
 * Positions come from real coordinates; see layout.ts for the frame.
 */

export type Footprint = {
  id: string;
  latin: string;
  english: string;
  x: number;
  z: number;
  /** Turn of the monument's local axis, radians from +x towards +z. */
  rot: number;
} & ({ shape: "rect"; w: number; d: number } | { shape: "circle"; r: number });

export const FOOTPRINTS: Footprint[] = [
  {
    // Not ancient: the balloon's landing ground, beside the museum (see
    // balloon/). First, so that the museum's own terrace has the last word.
    id: "balloon",
    latin: "Campus Volantis",
    english: "The balloon",
    shape: "circle",
    x: 444.6,
    z: 80.4,
    r: 12,
    rot: 0.34,
  },
  {
    // Not ancient: the city's museum, where visits begin (see artifact/).
    id: "artifact",
    latin: "Artifact",
    english: "Artifact, the museum",
    shape: "rect",
    x: 490,
    z: 90,
    w: 64,
    d: 44,
    rot: 0.34,
  },
  {
    id: "forum",
    latin: "Forum Romanum",
    english: "Roman Forum",
    shape: "rect",
    x: 90,
    z: 30,
    w: 480,
    d: 180,
    rot: 0.41,
  },
  {
    id: "fora",
    latin: "Fora Imperatorum",
    english: "Imperial Fora",
    shape: "rect",
    x: 20,
    z: -230,
    w: 380,
    d: 250,
    rot: 0.6,
  },
  {
    id: "colosseum",
    latin: "Amphitheatrum Flavium",
    english: "Colosseum",
    shape: "circle",
    x: 573,
    z: 255,
    r: 135,
    rot: 0.34,
  },
  {
    id: "ludus",
    latin: "Ludus Magnus",
    english: "Great Gladiator School",
    shape: "rect",
    x: 820,
    z: 300,
    w: 119,
    d: 97,
    rot: 0.34,
  },
  {
    id: "venus-roma",
    latin: "Templum Veneris et Romae",
    english: "Temple of Venus and Rome",
    shape: "rect",
    x: 330,
    z: 170,
    w: 170,
    d: 110,
    rot: 0.41,
  },
  {
    id: "palatine",
    latin: "Domus Augustana",
    english: "Imperial Palace",
    shape: "rect",
    x: 180,
    z: 370,
    w: 420,
    d: 300,
    rot: 0.6,
  },
  {
    id: "circus",
    latin: "Circus Maximus",
    english: "Circus Maximus",
    shape: "rect",
    x: -25,
    z: 710,
    w: 620,
    d: 150,
    rot: 0.56,
  },
  {
    id: "capitolium",
    latin: "Capitolium",
    english: "Temple of Jupiter",
    shape: "rect",
    x: -250,
    z: -40,
    w: 200,
    d: 170,
    rot: 0.5,
  },
  {
    id: "marcellus",
    latin: "Theatrum Marcelli",
    english: "Theatre of Marcellus",
    shape: "circle",
    x: -465,
    z: 78,
    r: 75,
    rot: -0.93,
  },
  {
    id: "pantheon",
    latin: "Pantheon",
    english: "Pantheon",
    shape: "rect",
    x: -697,
    z: -640,
    w: 150,
    d: 240,
    rot: 0,
  },
  {
    id: "stadium",
    latin: "Stadium Domitiani",
    english: "Stadium of Domitian",
    shape: "rect",
    x: -1013,
    z: -744,
    w: 110,
    d: 280,
    rot: 0,
  },
  {
    id: "pompey",
    latin: "Theatrum Pompeii",
    english: "Theatre of Pompey",
    shape: "rect",
    x: -930,
    z: -320,
    w: 320,
    d: 160,
    rot: 0,
  },
  {
    id: "hadrian",
    latin: "Mausoleum Hadriani",
    english: "Mausoleum of Hadrian",
    shape: "circle",
    x: -1577,
    z: -1177,
    r: 70,
    rot: 0,
  },
  {
    id: "augustus",
    latin: "Mausoleum Augusti",
    english: "Mausoleum of Augustus",
    shape: "circle",
    x: -730,
    z: -1499,
    r: 60,
    rot: 0,
  },
  {
    id: "caracalla",
    latin: "Thermae Antoninianae",
    english: "Baths of Caracalla",
    shape: "rect",
    x: 556,
    z: 1498,
    w: 340,
    d: 340,
    rot: 0.6,
  },
  {
    id: "diocletian",
    latin: "Thermae Diocletiani",
    english: "Baths of Diocletian",
    shape: "rect",
    x: 971,
    z: -1165,
    w: 360,
    d: 380,
    rot: -0.65,
  },
  {
    id: "castra",
    latin: "Castra Praetoria",
    english: "Praetorian Camp",
    shape: "rect",
    x: 1635,
    z: -1499,
    w: 440,
    d: 380,
    rot: -0.15,
  },
  {
    id: "claudius",
    latin: "Templum Divi Claudii",
    english: "Temple of Claudius",
    shape: "rect",
    x: 680,
    z: 555,
    w: 200,
    d: 180,
    rot: 0,
  },
  {
    // Not ancient: the players' street, with their homes, a church and a
    // mosque (see homes/). Turned so that its +x end looks to Mecca, and the
    // church's altar the other way, as in Constantine's own churches.
    id: "vicus",
    latin: "Vicus Novus",
    english: "New Street",
    shape: "rect",
    x: 380,
    z: -90,
    w: 134,
    d: 64,
    rot: 0.56,
  },
];

/** How far (x, z) lies outside the footprint: 0 inside. */
export function footprintDistance(f: Footprint, x: number, z: number) {
  const dx = x - f.x;
  const dz = z - f.z;
  if (f.shape === "circle") return Math.max(0, Math.hypot(dx, dz) - f.r);
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  const u = Math.abs(dx * c + dz * s) - f.w / 2;
  const v = Math.abs(-dx * s + dz * c) - f.d / 2;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0));
}

export function insideFootprint(
  f: Footprint,
  x: number,
  z: number,
  margin = 0,
) {
  const dx = x - f.x;
  const dz = z - f.z;
  if (f.shape === "circle") return Math.hypot(dx, dz) < f.r + margin;
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  const u = dx * c + dz * s;
  const v = -dx * s + dz * c;
  return Math.abs(u) < f.w / 2 + margin && Math.abs(v) < f.d / 2 + margin;
}
