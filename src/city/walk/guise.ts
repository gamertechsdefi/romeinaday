/**
 * What the player looks like before there is a life: a man or a woman, as
 * chosen on the front page, and whatever is tried on in the form for a new
 * life. Kept on this device, so that a visitor comes back as themselves.
 */
import { useSyncExternalStore } from "react";
import type { Character, Sex } from "../life/model";
import { SKIN_TONES } from "../people/agents";
import { HAIR_COLORS, HAIRS } from "./body";
import { FACES } from "./faces";

const KEY = "roma.guise";

const plain = (sex: Sex): Character => ({
  name: "Visitor",
  sex,
  skin: 1,
  face: 0,
  hair: HAIRS[sex][0],
  hairColor: HAIR_COLORS[0],
  origin: "Rome",
});
const FIRST = plain("male");

let guise = FIRST;
let loaded = false;
const listeners = new Set<() => void>();

const within = (n: unknown, list: readonly unknown[]): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < list.length;

/** What was kept, with anything odd put right. */
function read(raw: unknown): Character {
  const g = (raw ?? {}) as Partial<Character>;
  const made = plain(g.sex === "female" ? "female" : "male");
  if (within(g.skin, SKIN_TONES)) made.skin = g.skin;
  if (within(g.face, FACES[made.sex])) made.face = g.face;
  if (g.hair && HAIRS[made.sex].includes(g.hair)) made.hair = g.hair;
  if (g.hairColor && HAIR_COLORS.includes(g.hairColor))
    made.hairColor = g.hairColor;
  return made;
}

function tell() {
  for (const l of listeners) l();
}

/** Once, in the browser: as they were on the last visit. */
export function loadGuise() {
  if (loaded) return;
  loaded = true;
  try {
    guise = read(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    // A broken entry is forgotten.
  }
  tell();
}

/** Change some of it. As the other sex, the face and hair start afresh. */
export function setGuise(to: Partial<Character>) {
  guise =
    to.sex && to.sex !== guise.sex
      ? { ...plain(to.sex), skin: guise.skin, hairColor: guise.hairColor }
      : { ...guise, ...to };
  try {
    const { sex, skin, face, hair, hairColor } = guise;
    localStorage.setItem(
      KEY,
      JSON.stringify({ sex, skin, face, hair, hairColor }),
    );
  } catch {
    // Private mode: kept for this visit only.
  }
  tell();
}

export const useGuise = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => guise,
    () => FIRST,
  );
