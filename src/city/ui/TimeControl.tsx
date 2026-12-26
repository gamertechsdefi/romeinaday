"use client";

import { englishDate, latinDate } from "../economy/calendar";
import { writeHash } from "../lib/hash";
import { loafPrice } from "../life/model";
import { useLife } from "../life/store";
import { city, getCity, useCity } from "../state/store";
import { useTouch } from "../walk/input";
import {
  clockTime,
  FIRST_HOUR,
  LAST_HOUR,
  partOfDay,
  romanHourName,
} from "../world/sun";
import { card } from "./styles";

/** The time of day: a slider through the daylight hours, and a play button. */
export default function TimeControl({ menu = false }: { menu?: boolean }) {
  const hour = useCity((s) => s.hour);
  const running = useCity((s) => s.dayRunning);
  const sheet = useCity(
    (s) => s.selected !== null || s.person !== null || s.economyOpen,
  );
  const date = useCity((s) => s.economy.date);
  const festival = useCity((s) => s.economy.today.festival);
  const living = useLife((s) => s.living);
  const walking = useCity((s) => s.walking);
  const wheat = useCity((s) => s.economy.index.wheat);
  const trend = useCity((s) => s.economy.trend.wheat);
  const ships = useCity((s) => s.economy.today.ships);
  const landing = useCity((s) => s.landing);
  const touch = useTouch();

  // The landing page has the screen to itself (on a phone it would sit on
  // its buttons).
  if (landing) return null;
  // On foot by touch it is in the menu (PhoneHud.tsx).
  if (touch && walking && !menu) return null;

  return (
    <div
      className={
        menu
          ? "w-full"
          : `pointer-events-none absolute inset-x-4 bottom-16 flex flex-col items-end gap-1.5 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-72 ${
              // On phones the info sheet takes the bottom of the screen.
              sheet ? "max-sm:hidden" : ""
            }`
      }
    >
      <div
        className={`${card} pointer-events-auto w-full rounded-lg px-3 py-2`}
      >
        <div className="flex items-baseline gap-2">
          <span className="font-[family-name:var(--display)] text-xs tracking-[0.12em] text-[var(--terracotta)]">
            {romanHourName(hour).toUpperCase()}
          </span>
          <span className="text-xs text-[var(--ink-soft)]">
            {partOfDay(hour)} · {clockTime(hour)}
          </span>
        </div>
        <p
          className="truncate text-[0.68rem] text-[var(--ink-soft)]"
          title={englishDate(date)}
        >
          <span className="italic">{latinDate(date)}</span> ·{" "}
          {englishDate(date)}
          {festival ? ` · ${festival}` : ""}
        </p>
        {/* A life's clock runs by itself: no turning it back. */}
        {walking && (
          // The city's market, felt in the street: what bread costs today.
          <p className="mt-0.5 truncate text-[0.68rem] text-[var(--ink-soft)]">
            Bread {loafPrice(wheat)} d{" "}
            <span
              className={
                trend > 0 ? "text-[#8e2f25]" : trend < 0 ? "text-[#4f6a2f]" : ""
              }
            >
              {trend > 0 ? "▲" : trend < 0 ? "▼" : ""}
            </span>
            {ships > 0
              ? ` · ${ships} grain ${ships === 1 ? "ship" : "ships"} in today`
              : " · no grain ships today"}
          </p>
        )}
        <div
          className={`mt-1 items-center gap-2 ${living ? "hidden" : "flex"}`}
        >
          <button
            type="button"
            onClick={() => {
              city.runDay(!running);
              // Stopping leaves a linkable time; a running day has none.
              writeHash("hour", running ? getCity().hour.toFixed(2) : null);
            }}
            aria-pressed={running}
            aria-label={running ? "Stop the day" : "Let the day pass"}
            title={running ? "Stop the day" : "Let the day pass"}
            className="flex size-6 shrink-0 touch:size-11 items-center justify-center rounded-full border border-[var(--line)] text-[var(--ink)] hover:border-[var(--terracotta)] hover:text-[var(--terracotta)]"
          >
            <svg viewBox="0 0 12 12" className="size-2.5" aria-hidden="true">
              {running ? (
                <path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" />
              ) : (
                <path d="M2.5 1l8 5-8 5z" fill="currentColor" />
              )}
            </svg>
          </button>
          <input
            type="range"
            min={FIRST_HOUR}
            max={LAST_HOUR}
            step={0.05}
            value={hour}
            onChange={(e) => {
              city.runDay(false);
              city.setHour(Number(e.target.value));
              writeHash("hour", e.target.value);
            }}
            aria-label="Time of day"
            aria-valuetext={`${romanHourName(hour)}, ${clockTime(hour)}`}
            className="h-1 w-full touch:h-8 cursor-pointer accent-[var(--terracotta)]"
          />
        </div>
      </div>
    </div>
  );
}
