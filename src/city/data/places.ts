import { HILLS } from "./layout";

/** A named place shown as a floating label over the city. */
export type Place = {
  key: string;
  latin: string;
  english: string;
  kind: "hill" | "area";
  x: number;
  z: number;
  /** Metres above the ground at (x, z). */
  lift: number;
  /** Which label gives way when two collide on screen: lower wins. */
  rank: number;
};

export const PLACES: Place[] = [
  ...HILLS.filter((h) => h.id !== "vatican").map<Place>((h) => ({
    key: h.id,
    latin: h.latin,
    english: h.seven ? `${h.english} Hill` : h.english,
    kind: "hill",
    x: h.x,
    z: h.z,
    lift: 35,
    rank: h.seven ? 0 : 1,
  })),
  {
    key: "artifact",
    latin: "Artifact",
    english: "The museum",
    kind: "area",
    x: 490,
    z: 90,
    lift: 22,
    rank: 0,
  },
  {
    key: "vicus",
    latin: "Vicus Novus",
    english: "Your street: home, church, mosque",
    kind: "area",
    x: 380,
    z: -90,
    lift: 30,
    rank: 0,
  },
  {
    key: "tiber",
    latin: "Tiberis",
    english: "River Tiber",
    kind: "area",
    x: -1560,
    z: -1000,
    lift: 20,
    rank: 2,
  },
  {
    key: "campus",
    latin: "Campus Martius",
    english: "Field of Mars",
    kind: "area",
    x: -800,
    z: -900,
    lift: 25,
    rank: 1,
  },
  {
    key: "trastevere",
    latin: "Trans Tiberim",
    english: "Across the Tiber",
    kind: "area",
    x: -1300,
    z: 650,
    lift: 25,
    rank: 1,
  },
];
