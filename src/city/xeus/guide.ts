/**
 * Xeus as the player's guide: whether he is being asked, what he is saying
 * unasked, and what he has already said on this device.
 */
import { useSyncExternalStore } from "react";

export type Tip = { id: string; text: string };
type Guide = { open: boolean; tip: Tip | null };

const KEY = "roma.xeus";
let state: Guide = { open: false, tip: null };
const none: Guide = state;
let said: Set<string> | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<Guide>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function told() {
  if (said) return said;
  said = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(saved)) said = new Set(saved.map(String));
  } catch {
    // A broken entry is forgotten.
  }
  return said;
}

export const guide = {
  get: () => state,
  ask(open: boolean) {
    if (open !== state.open) set({ open, tip: open ? null : state.tip });
  },
  hasSaid: (id: string) => told().has(id),
  /** Each thing is said once, ever. */
  say(tip: Tip) {
    if (told().has(tip.id)) return;
    told().add(tip.id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...told()]));
    } catch {
      // Private mode: said again on the next visit.
    }
    set({ tip });
  },
  hush() {
    if (state.tip) set({ tip: null });
  },
};

export function useGuide<T>(select: (g: Guide) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => select(state),
    () => select(none),
  );
}
