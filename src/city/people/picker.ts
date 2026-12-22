/**
 * Finding the person under a click. The scene registers how; the monuments'
 * click handler and the canvas's missed-click handler both ask, so a figure
 * standing in front of a monument is picked rather than the monument.
 */
import { city } from "../state/store";

type Picker = (clientX: number, clientY: number) => number | null;

let picker: Picker | null = null;

export function setPicker(p: Picker | null) {
  picker = p;
}

/** Select the person at a click; returns whether there was one. */
export function pickPerson(clientX: number, clientY: number) {
  const index = picker?.(clientX, clientY) ?? null;
  if (index === null) return false;
  city.selectPerson(index);
  return true;
}
