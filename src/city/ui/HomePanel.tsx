"use client";

import { useCrime } from "../crime/state";
import {
  dirt,
  ease,
  furnish,
  improve,
  owns,
  ROOMS,
  THINGS,
  type ThingId,
} from "../homes/rules";
import {
  showHome,
  spend,
  useHome,
  useHomePanel,
  useResting,
} from "../homes/state";
import { useLife } from "../life/store";
import { card, chip } from "./styles";
import { Purse } from "./Vitals";

const SIGNS: Record<ThingId, string> = {
  lamps: "M3 12h9l5-3v2l-4 4H5ZM15 3q2 2.5 0 4q-2-1.5 0-4ZM7 15h4v3H7Z",
  jar: "M7 2h6v2l-1 1q4 3 4 7q0 4-4 6H8q-4-2-4-6q0-4 4-7L7 4Z",
  brazier:
    "M3 8h14l-2 5H5ZM6 13l-2 5h1.5l2-5ZM14 13l2 5h-1.5l-2-5ZM10 1q3 3 0 6q-3-3 0-6Z",
  rug: "M3 5h14v10H3ZM5 7v6h10V7ZM3 3h1v1H3ZM7 3h1v1H7ZM12 3h1v1h-1ZM16 3h1v1h-1ZM3 16h1v1H3ZM7 16h1v1H7ZM12 16h1v1h-1ZM16 16h1v1h-1ZM10 8l3 2-3 2-3-2Z",
  shrine:
    "M10 1l8 5H2ZM3 7h2v8H3ZM15 7h2v8h-2ZM2 16h16v2H2ZM10 8q2 2 0 4q-2-2 0-4ZM8 13h4v2H8Z",
  table: "M2 7h16v2H2ZM9 9h2v5l3 4h-2l-2-3-2 3H6l3-4Z",
  bed: "M2 4h2v6h14v7h-2v-3H4v3H2ZM5 7h5v2H5ZM11 7h6v2h-6Z",
  mill: "M4 12h12v5H4ZM5 7h10v4H5ZM12 2h1.5v5H12Z",
};

/** What can be bought for the house, and done to it. */
export default function HomePanel() {
  const open = useHomePanel();
  const resting = useResting();
  const home = useHome();
  const living = useLife((s) => s.living);
  const mine = useLife((s) => s.life?.denarii ?? 0);
  const purse = useCrime((s) => s.purse);
  if (resting)
    return (
      <div className="pointer-events-auto absolute inset-0 z-20 flex animate-[night_3.4s_ease-in-out_forwards] items-center justify-center bg-[#0d0b0a]">
        <p className="font-[family-name:var(--display)] text-lg tracking-[0.2em] text-[var(--parchment)]">
          YOU SLEEP
        </p>
      </div>
    );
  if (!open) return null;
  const denarii = living ? mine : purse;
  const next = ROOMS[home.level + 1];
  const comfort = ease(home);
  const patches = dirt(home);
  const head = "mt-3 text-[0.65rem] tracking-[0.16em] text-[var(--terracotta)]";
  const btn = `${chip} shrink-0 whitespace-nowrap disabled:opacity-40 touch:min-h-11`;
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.25)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-title"
        className={`${card} flex max-h-full w-full max-w-md flex-col rounded-md px-5 py-4 text-sm text-[var(--ink)]`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="home-title"
            className="flex-1 font-[family-name:var(--display)] tracking-[0.18em]"
          >
            YOUR HOME
          </h2>
          <Purse denarii={denarii} />
          <button
            type="button"
            className={chip}
            onClick={() => showHome(false)}
          >
            Close
          </button>
        </div>
        <div className="overflow-y-auto pr-1">
          <div className="mt-2 flex items-center gap-2 text-xs text-[var(--ink-soft)]">
            <span>Comfort</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--line)]/40">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#c8961e] to-[#b5532c] transition-[width] duration-500"
                style={{ width: `${Math.round(comfort * 100)}%` }}
              />
            </div>
            <span className="tabular-nums">{Math.round(comfort * 100)}%</span>
          </div>
          <p className="mt-1 text-xs italic text-[var(--ink-soft)]">
            {living
              ? "The better the room you wake in, the more slowly the day tires you."
              : "It is kept for you on this device."}
            {patches > 0 &&
              ` The floor wants sweeping in ${patches} ${patches === 1 ? "place" : "places"}.`}
          </p>

          <h3 className={head}>THE ROOM</h3>
          <div className="flex items-center gap-3 border-b border-[var(--line)]/50 py-1.5">
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{ROOMS[home.level].name}</span>
              <span className="block text-xs text-[var(--ink-soft)]">
                {ROOMS[home.level].does}
              </span>
            </span>
            <span className="text-xs text-[var(--ink-soft)]">Now</span>
          </div>
          {next && (
            <div className="flex items-center gap-3 border-b border-[var(--line)]/50 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{next.name}</span>
                <span className="block text-xs text-[var(--ink-soft)]">
                  {next.does}
                </span>
              </span>
              <button
                type="button"
                className={btn}
                disabled={!improve(home, denarii).ok}
                aria-label={`Have it done: ${next.name}, ${next.price} denarii`}
                onClick={() => spend(null)}
              >
                {next.price} d
              </button>
            </div>
          )}

          <h3 className={head}>FOR THE HOUSE</h3>
          <ul>
            {THINGS.filter((t) => living || t.id !== "mill").map((t) => {
              const have = owns(home, t.id);
              return (
                <li
                  key={t.id}
                  className="flex items-center gap-3 border-b border-[var(--line)]/50 py-1.5"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded border border-[var(--line)] bg-[var(--parchment)] text-[#5a4410]">
                    <svg
                      viewBox="0 0 20 20"
                      className="size-6"
                      aria-hidden="true"
                    >
                      <path
                        d={SIGNS[t.id]}
                        fill="currentColor"
                        fillRule="evenodd"
                      />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{t.name}</span>{" "}
                    <i className="text-xs text-[var(--ink-soft)]">{t.latin}</i>
                    <span className="block text-xs text-[var(--ink-soft)]">
                      {t.does}
                    </span>
                  </span>
                  {have ? (
                    <span className="text-xs text-[var(--ink-soft)]">
                      Yours
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={btn}
                      disabled={!furnish(home, denarii, t.id).ok}
                      aria-label={`Buy: ${t.name}, ${t.price} denarii`}
                      onClick={() => spend(t.id)}
                    >
                      {t.price} d
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs italic text-[var(--ink-soft)]">
            {living
              ? "Work at the Emporium pays for it, or a win at the games."
              : "Win denarii in the Circus, on the sand of the Colosseum, or by selling fish."}
          </p>
        </div>
      </div>
    </div>
  );
}
