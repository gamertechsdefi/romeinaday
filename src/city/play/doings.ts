/**
 * What E and R do where the player stands, for everything there is to play
 * at. The same for a life and a visitor: only who pays differs.
 */

import { byArena } from "../arena/place";
import { RING } from "../arena/ring";
import { atDoor, byBaths, inBaths, roomAt } from "../baths/plan";
import { BOAT, BOAT_HIRE } from "../boat/boat";
import { landings, mooring } from "../boat/place";
import { byCircus, inCircus } from "../circus/place";
import { howMany, worth } from "../fish/rules";
import type { Life } from "../life/model";
import type { Place } from "../life/places";
import { lifeActions } from "../life/store";
import { PLAYER } from "../walk/player";
import {
  armsNow,
  cast,
  fishNow,
  HALLS,
  leaveDrive,
  leaveFight,
  nextPurse,
  playNow,
  pull,
  reelIn,
  sellGuestFish,
  sitAtTable,
  startDrive,
  startFight,
  throughDoor,
} from "./state";

export type Doing = {
  hint?: string;
  run?: () => void;
  alt?: string;
  altRun?: () => void;
};

/** A skiff from this landing, for a life or lent to a visitor. */
function takeBoat(place: Place, life: Life | null) {
  const l = landings().find((k) => `boats:${k.id}` === place.id);
  if (!l) return;
  const out = () => {
    const at = mooring(l);
    Object.assign(BOAT, { ...at, has: true, on: true, speed: 0, oar: 0 });
  };
  if (!life || life.boat) return out();
  lifeActions.act({ type: "hireBoat" }).then((ok) => {
    if (ok) out();
  });
}

export function doingAt(
  at: { x: number; z: number; grounded: boolean },
  place: Place | null,
  life: Life | null,
): Doing | null {
  const { mode, bite, fought } = playNow();
  if (mode === "drive")
    return { alt: "R · Leave the race", altRun: leaveDrive };
  if (mode === "fight")
    return fought
      ? { alt: "R · Leave the sand", altRun: leaveFight }
      : { alt: "R · Yield", altRun: leaveFight };
  if (mode === "line")
    return bite
      ? { hint: "E · Pull it in!", run: () => void pull() }
      : {
          hint: "Wait for the float to go under",
          run: () => void pull(),
          alt: "R · Put the rod away",
          altRun: reelIn,
        };
  if (mode === "table") return {};
  if (!at.grounded) return null;

  if (inBaths(at.x, at.z)) {
    if (atDoor(at.x, at.z))
      return { hint: "E · Go back to the street", run: throughDoor };
    const room = roomAt(at.x, at.z);
    return room ? { hint: room.name } : null;
  }
  switch (place?.kind) {
    case "tavern":
      return {
        hint: "E · Join the dice table",
        run: () => sitAtTable(place.name),
      };
    case "fishmonger": {
      const fish = fishNow();
      const n = howMany(fish);
      if (!n) return { hint: "The fishmonger buys what you catch" };
      return {
        hint: `E · Sell ${n === 1 ? "your fish" : `your ${n} fish`} (+${worth(fish)} denarii)`,
        run: () =>
          life ? void lifeActions.act({ type: "sellFish" }) : sellGuestFish(),
        ...(life && {
          alt: "R · Have one fried",
          altRun: () => void lifeActions.act({ type: "cookFish" }),
        }),
      };
    }
    case "fishing":
      return { hint: "E · Cast a line", run: () => cast(place.yaw) };
    case "boats":
      return {
        hint:
          life && !life.boat
            ? `E · Hire a skiff for the day (${BOAT_HIRE} denarii)`
            : "E · Take a skiff out",
        run: () => takeBoat(place, life),
        alt: "R · Cast a line",
        altRun: () => cast(place.yaw),
      };
  }
  if (RING.school.on(at.x, at.z, 1))
    return {
      hint: "E · Practise with the trainer",
      run: () => startFight("school"),
    };
  // Left to R, beside the way to a seat.
  if (byArena(at.x, at.z))
    return {
      alt: armsNow().trained
        ? `R · Fight in the arena (win ${nextPurse()} denarii)`
        : "R · Fight in the arena",
      altRun: () => startFight("arena"),
    };
  if (byCircus(at.x, at.z) && !inCircus(at.x, at.z))
    return { alt: "R · Drive a chariot", altRun: startDrive };
  if (HALLS.ready && byBaths(at.x, at.z))
    return { hint: "E · Go in to the baths", run: throughDoor };
  return null;
}

/** Their own boat, within a step. */
export const boatNear = () =>
  BOAT.has &&
  !BOAT.on &&
  Math.hypot(BOAT.x - PLAYER.x, BOAT.z - PLAYER.z) < 4.2;
