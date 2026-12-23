/**
 * Artifact, the museum where visits begin (see artifact/plan.ts): a hall on
 * a podium, a portico of six columns under a pediment, a skylight down the
 * roof, and plinths carrying small models of the monuments. The ad boards,
 * placards and the name over the door are drawn on top (artifact/Museum.tsx).
 */
import {
  COLUMN,
  DOOR_HALF,
  DOOR_HEIGHT,
  EXHIBITS,
  type Exhibit,
  FLOOR,
  HALL_X,
  HALL_Z,
  HEIGHT,
  PLINTH,
  PORTICO,
  SKYLIGHT_HALF,
  WALL,
} from "../artifact/plan";
import type { Builder } from "../kit/builder";
import { column, dome, ellipse, gable, spread } from "../kit/parts";

/** A small model of a monument, standing on (0, 0, 0). */
function model(b: Builder, kind: Exhibit["model"]) {
  switch (kind) {
    case "ring":
      b.sweep("travertine", ellipse(0.55, 0.46, 40), true, [
        [-0.09, 0],
        [0.09, 0],
        [0.09, 0.4],
        [-0.09, 0.4],
        [-0.09, 0],
      ]);
      b.box("sand", 0, 0, 0, 0.7, 0.03, 0.55);
      break;
    case "dome":
      b.cyl("marble", 0, 0, 0, 0.42, 0.3, 24);
      dome(b, "bronze", 0, 0.3, 0, 0.42, 0.9);
      b.box("marble", 0, 0, 0.5, 0.6, 0.38, 0.28);
      break;
    case "track":
      b.box("sand", 0, 0, 0, 1.15, 0.04, 0.42);
      b.box("dark", 0, 0.04, 0, 0.7, 0.05, 0.05);
      b.box("travertine", 0, 0, 0.24, 1.15, 0.16, 0.06);
      b.box("travertine", 0, 0, -0.24, 1.15, 0.16, 0.06);
      break;
    case "temple":
      b.box("marble", 0, 0, 0, 0.5, 0.12, 0.8);
      for (const x of spread(-0.19, 0.19, 4))
        b.cyl("marble", x, 0.12, 0.34, 0.03, 0.42, 8);
      b.box("marble", 0, 0.12, -0.08, 0.42, 0.42, 0.55);
      gable(b, "roof", 0, 0.54, 0, 0.5, 0.82, 0.14);
      break;
    case "baths":
      b.box("brick", 0, 0, 0, 1, 0.3, 0.7);
      b.box("brick", 0, 0.3, 0, 0.5, 0.2, 0.4);
      dome(b, "stucco", 0, 0.5, 0, 0.16, 0.8);
      break;
    case "court":
      b.box("stucco", 0, 0, -0.33, 0.9, 0.22, 0.08);
      b.box("stucco", 0, 0, 0.33, 0.9, 0.22, 0.08);
      b.box("stucco", -0.41, 0, 0, 0.08, 0.22, 0.6);
      b.box("stucco", 0.41, 0, 0, 0.08, 0.22, 0.6);
      b.box("sand", 0, 0, 0, 0.5, 0.03, 0.36);
      break;
  }
}

export function artifact(b: Builder) {
  const outX = HALL_X + WALL;
  const outZ = HALL_Z + WALL;
  const porticoEnd = outZ + PORTICO;

  // The podium under hall and portico, and steps up to it at the front.
  const back = -(outZ + 1);
  b.box(
    "paving",
    0,
    0,
    (back + porticoEnd) / 2,
    outX * 2 + 2,
    FLOOR,
    porticoEnd - back,
  );
  for (let k = 1; k < 3; k++) {
    const h = FLOOR - k * 0.2;
    b.box("paving", 0, 0, porticoEnd + (k - 0.5) * 0.6, outX * 2 + 2, h, 0.6);
  }
  // A marble floor inside.
  b.box("marble", 0, FLOOR, 0, HALL_X * 2, 0.03, HALL_Z * 2);

  // The walls: back, sides, and the front with its door.
  const h = HEIGHT - FLOOR;
  b.box("stucco", 0, FLOOR, -HALL_Z - WALL / 2, outX * 2, h, WALL);
  b.box("stucco", -HALL_X - WALL / 2, FLOOR, 0, WALL, h, HALL_Z * 2);
  b.box("stucco", HALL_X + WALL / 2, FLOOR, 0, WALL, h, HALL_Z * 2);
  const leaf = outX - DOOR_HALF;
  for (const sx of [-1, 1]) {
    b.box(
      "stucco",
      sx * (DOOR_HALF + leaf / 2),
      FLOOR,
      HALL_Z + WALL / 2,
      leaf,
      h,
      WALL,
    );
  }
  b.box(
    "stucco",
    0,
    FLOOR + DOOR_HEIGHT,
    HALL_Z + WALL / 2,
    DOOR_HALF * 2,
    HEIGHT - FLOOR - DOOR_HEIGHT,
    WALL,
  );
  // The doorway's frame.
  b.box(
    "marble",
    -DOOR_HALF - 0.3,
    FLOOR,
    outZ + 0.05,
    0.6,
    DOOR_HEIGHT + 0.6,
    0.2,
  );
  b.box(
    "marble",
    DOOR_HALF + 0.3,
    FLOOR,
    outZ + 0.05,
    0.6,
    DOOR_HEIGHT + 0.6,
    0.2,
  );
  b.box(
    "marble",
    0,
    FLOOR + DOOR_HEIGHT,
    outZ + 0.05,
    DOOR_HALF * 2 + 1.2,
    0.6,
    0.2,
  );
  // A plinth course round the walls inside, and a cornice outside.
  b.box("travertine", 0, FLOOR, -HALL_Z + 0.1, HALL_X * 2, 0.5, 0.2);
  b.box("travertine", -HALL_X + 0.1, FLOOR, 0, 0.2, 0.5, HALL_Z * 2);
  b.box("travertine", HALL_X - 0.1, FLOOR, 0, 0.2, 0.5, HALL_Z * 2);
  b.box("marble", 0, HEIGHT - 0.5, -outZ - 0.2, outX * 2 + 0.8, 0.7, 0.4);
  b.box("marble", -outX - 0.2, HEIGHT - 0.5, 0, 0.4, 0.7, outZ * 2);
  b.box("marble", outX + 0.2, HEIGHT - 0.5, 0, 0.4, 0.7, outZ * 2);

  // The roof, open down the middle for light, crossed by beams.
  const slab = outZ - SKYLIGHT_HALF;
  for (const sz of [-1, 1]) {
    b.box(
      "roof",
      0,
      HEIGHT,
      sz * (SKYLIGHT_HALF + slab / 2),
      outX * 2,
      0.5,
      slab,
    );
  }
  for (const x of spread(-HALL_X + 2, HALL_X - 2, 11)) {
    b.box("dark", x, HEIGHT - 0.2, 0, 0.35, 0.6, SKYLIGHT_HALF * 2);
  }

  // The portico: six columns, an entablature, and the pediment.
  const cz = porticoEnd - 0.9;
  for (const x of spread(-outX + 1.5, outX - 1.5, 6)) {
    column(b, "marble", x, FLOOR, cz, COLUMN, 0.55);
  }
  const top = FLOOR + COLUMN;
  b.box(
    "marble",
    0,
    top,
    outZ + PORTICO / 2,
    outX * 2,
    HEIGHT - top + 0.5,
    PORTICO + 0.4,
  );
  gable(
    b,
    "roof",
    0,
    HEIGHT + 0.5,
    outZ + PORTICO / 2 - 1,
    outX * 2 + 0.6,
    PORTICO + 2.6,
    3.2,
  );

  // The exhibits: plinths, each with its monument in small.
  for (const e of EXHIBITS) {
    b.box("marble", e.x, FLOOR, e.z, 1.5, PLINTH, 1.5);
    b.box("travertine", e.x, FLOOR, e.z, 1.7, 0.15, 1.7);
    b.at(e.x, FLOOR + PLINTH, e.z, 0, () => model(b, e.model));
  }
}
