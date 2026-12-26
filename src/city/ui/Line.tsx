"use client";

import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useCity } from "../state/store";

/**
 * The one notice at the top of a phone's screen. Every popup that by keyboard
 * has a card of its own is by touch a Line: only the weightiest shows, and
 * the others wait their turn.
 */
export const RANK = {
  hand: 100,
  dying: 95,
  held: 90,
  task: 85,
  word: 80,
  play: 70,
  fight: 65,
  wanted: 60,
  prompt: 55,
  sight: 50,
  tip: 40,
  show: 30,
  turn: 10,
} as const;

type Entry = { rank: number; n: number };
const up = new Map<object, Entry>();
const listeners = new Set<() => void>();
let count = 0;
let top: object | null = null;
function settle() {
  let best: object | null = null;
  let most: Entry | null = null;
  // Of equals, the one that came first.
  for (const [k, e] of up)
    if (!most || e.rank > most.rank || (e.rank === most.rank && e.n < most.n)) {
      best = k;
      most = e;
    }
  if (best === top) return;
  top = best;
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Give it a key, so that a new thing to say is a new line. */
export default function Line({
  rank,
  ms,
  onDone,
  onTap,
  tapLabel,
  fixed = false,
  bad = false,
  long = false,
  children,
}: {
  rank: keyof typeof RANK;
  /** Gone after so long on the screen; waiting does not count. */
  ms?: number;
  onDone?: () => void;
  onTap?: () => void;
  tapLabel?: string;
  /** Not to be swiped away. */
  fixed?: boolean;
  bad?: boolean;
  /** Two lines of it, and all of it at a tap. */
  long?: boolean;
  children: ReactNode;
}) {
  const [me] = useState(() => ({}));
  const [gone, setGone] = useState(false);
  const [whole, setWhole] = useState(false);
  const from = useRef<[number, number] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const weight = RANK[rank];
  // Out of sight while the map or the landing page is up.
  const hidden = useCity((s) => s.mapOpen || s.landing);
  const first = useSyncExternalStore(
    subscribe,
    () => top === me,
    () => false,
  );
  const shown = first && !gone && !hidden;

  useEffect(() => {
    if (gone) return;
    up.set(me, { rank: weight, n: ++count });
    settle();
    return () => {
      up.delete(me);
      settle();
    };
  }, [me, weight, gone]);

  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  const away = () => {
    setGone(true);
    done.current?.();
  };
  // What it was shown for before something weightier came counts too.
  const spent = useRef(0);
  useEffect(() => {
    if (!shown || !ms) return;
    const began = performance.now();
    const t = window.setTimeout(
      () => {
        setGone(true);
        done.current?.();
      },
      Math.max(900, (whole ? ms * 2 : ms) - spent.current),
    );
    return () => {
      window.clearTimeout(t);
      spent.current += performance.now() - began;
    };
  }, [shown, ms, whole]);

  if (!shown) return null;

  const drag = (e: PointerEvent, over: boolean) => {
    const at = from.current;
    if (!at || !box.current) return;
    const dx = e.clientX - at[0];
    const dy = Math.min(0, e.clientY - at[1]);
    if (!over) {
      box.current.style.transform = `translate(${dx}px, ${dy}px)`;
      return;
    }
    from.current = null;
    box.current.style.transform = "";
    if (Math.abs(dx) > 45 || dy < -18) away();
  };
  const tap = onTap ?? (long && !whole ? () => setWhole(true) : undefined);
  const look = `flex max-w-full items-center gap-2.5 rounded-2xl border px-3 py-1.5 text-left text-xs leading-snug shadow-[0_2px_12px_rgba(20,14,8,0.35)] backdrop-blur-sm ${bad ? "border-[#e08a72]/70 bg-[rgba(112,30,22,0.9)] text-[#fff3e4]" : "border-[var(--card)]/25 bg-[rgba(38,28,20,0.8)] text-[var(--card)]"}`;
  const inner =
    long && !whole ? (
      <span className="line-clamp-2">{children}</span>
    ) : (
      children
    );
  return (
    <div
      data-line={rank}
      className="pointer-events-none absolute inset-x-3 top-[10.25rem] z-10 flex justify-center short:left-44 short:right-[11.75rem] short:top-2.5"
    >
      <div
        ref={box}
        aria-live="polite"
        className="pointer-events-auto min-w-0 max-w-full touch-none animate-[line-in_0.22s_ease-out]"
        onPointerDown={(e) => {
          if (!fixed) from.current = [e.clientX, e.clientY];
        }}
        onPointerMove={(e) => drag(e, false)}
        onPointerUp={(e) => drag(e, true)}
        onPointerLeave={(e) => drag(e, true)}
        onPointerCancel={(e) => drag(e, true)}
      >
        {tap ? (
          <button
            type="button"
            aria-label={tapLabel}
            className={`${look} min-h-11`}
            onClick={tap}
          >
            {inner}
          </button>
        ) : (
          <div className={look}>{inner}</div>
        )}
      </div>
    </div>
  );
}

/** Something to press at the end of a line. */
export function LineButton({
  onPress,
  children,
}: {
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="-my-0.5 -mr-1.5 min-h-11 shrink-0 rounded-xl bg-[var(--terracotta)] px-3 font-semibold text-[var(--card)] active:scale-95"
    >
      {children}
    </button>
  );
}

/** A bar inside a line: a purse being picked, a foe's health. */
export function LineBar({
  share,
  seconds,
  colour = "#e0a21f",
}: {
  share?: number;
  /** Fills by itself in this long. */
  seconds?: number;
  colour?: string;
}) {
  return (
    <span className="block h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-[var(--card)]/25">
      <span
        className="block h-full origin-left rounded-full transition-[width] duration-150"
        style={
          seconds
            ? {
                background: colour,
                animation: `fill-up ${seconds}s linear forwards`,
              }
            : { background: colour, width: `${100 * (share ?? 0)}%` }
        }
      />
    </span>
  );
}
