/**
 * The sun through one spring day in Rome, and the light it casts. Pure
 * functions of the hour (modern clock time), shared by the sky, the lights,
 * the haze and the lamps in the windows.
 */
import { Color, Vector3 } from "three";

/** Spring: the sun rises a little after six and sets a little after seven. */
export const SUNRISE = 6;
export const SUNSET = 19.25;
/** The slider stops short of the horizon, where the light would be gone. */
export const FIRST_HOUR = 6.4;
export const LAST_HOUR = 19;
/** Late afternoon: long shadows, warm light. The view the city opens on. */
export const DEFAULT_HOUR = 16.75;

/** Highest the sun climbs, at noon: about 52° in April at Rome's latitude. */
const MAX_ELEVATION = 0.9;

export function smooth(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Share of the day's light gone by, 0 at sunrise and 1 at sunset. */
function dayFraction(hour: number) {
  return (hour - SUNRISE) / (SUNSET - SUNRISE);
}

/**
 * The Romans split daylight into twelve hours, long in summer and short in
 * winter. Returns 1–12, or 0 outside daylight.
 */
export function romanHour(hour: number) {
  const t = dayFraction(hour);
  if (t < 0 || t >= 1) return 0;
  return Math.floor(t * 12) + 1;
}

const ROMAN = [
  "",
  "prima",
  "secunda",
  "tertia",
  "quarta",
  "quinta",
  "sexta",
  "septima",
  "octava",
  "nona",
  "decima",
  "undecima",
  "duodecima",
];

export function romanHourName(hour: number) {
  const n = romanHour(hour);
  return n ? `Hora ${ROMAN[n]}` : "Nox";
}

export function clockTime(hour: number) {
  const h = Math.floor(hour);
  const m = Math.floor((hour - h) * 60);
  return `${h}:${m.toString().padStart(2, "0")}`;
}

/** How the day feels at an hour, for the readout. */
export function partOfDay(hour: number) {
  if (hour < 8) return "Dawn";
  if (hour < 11) return "Morning";
  if (hour < 13.5) return "Midday";
  if (hour < 17) return "Afternoon";
  if (hour < 18.3) return "Evening";
  return "Dusk";
}

const NOON_LIGHT = new Color("#fff4e2");
const LOW_LIGHT = new Color("#ffb070");
const NOON_HAZE = new Color("#dad9d0");
const GOLDEN_HAZE = new Color("#e2cdb0");
const DUSK_HAZE = new Color("#c4a08c");
const DAY_SKY = new Color("#cfdcea");
const DUSK_SKY = new Color("#8c97b8");

export type SunState = {
  /** Unit vector pointing at the sun (x east, y up, z south). */
  direction: Vector3;
  elevation: number;
  light: Color;
  intensity: number;
  haze: Color;
  sky: Color;
  ambient: number;
  /** 0 by day, 1 when every lamp that will be lit is lit. */
  lamps: number;
};

export function sunAt(hour: number, out?: SunState): SunState {
  const t = dayFraction(hour);
  const elevation = Math.max(0.015, MAX_ELEVATION * Math.sin(Math.PI * t));
  // From east-north-east at dawn, through south at noon, to west-north-west.
  const azimuth = -0.35 + t * (Math.PI + 0.7);
  const s = out ?? {
    direction: new Vector3(),
    elevation: 0,
    light: new Color(),
    intensity: 0,
    haze: new Color(),
    sky: new Color(),
    ambient: 0,
    lamps: 0,
  };
  s.direction
    .set(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth),
    )
    .normalize();
  s.elevation = elevation;

  // Low sun: warmer, weaker light; golden haze, then dusky violet.
  const warm = 1 - smooth(0.06, 0.8, elevation);
  const dusk = 1 - smooth(0.02, 0.16, elevation);
  s.light.copy(NOON_LIGHT).lerp(LOW_LIGHT, warm);
  s.intensity = 0.5 + 2.7 * smooth(0.0, 0.32, elevation);
  s.haze.copy(NOON_HAZE).lerp(GOLDEN_HAZE, warm).lerp(DUSK_HAZE, dusk);
  s.sky.copy(DAY_SKY).lerp(DUSK_SKY, dusk);
  s.ambient = 0.2 + 0.35 * dusk;
  s.lamps = 1 - smooth(0.03, 0.2, elevation);
  return s;
}

/**
 * Shared shader uniform: how strongly the lamps in the windows glow. Written
 * by the atmosphere each frame, read by the districts' window shader.
 */
export const LAMPS = { value: 0 };
