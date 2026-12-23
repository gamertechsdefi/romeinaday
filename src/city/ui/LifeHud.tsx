"use client";

import { useEffect } from "react";
import { SECONDS_PER_HOUR } from "../life/clock";
import { journey, loafPrice, RENT_WEEK, TRADES } from "../life/model";
import { lifeActions, useLife, worldNow } from "../life/store";
import { destinations } from "../life/travel";
import { city, useCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { LAST_HOUR } from "../world/sun";
import GoalPointer from "./GoalPointer";
import { card, chip } from "./styles";

const ICONS = {
  // A round loaf, scored.
  fed: (
    <path
      d="M3 11.5C3 7.9 6.1 5.5 10 5.5s7 2.4 7 6c0 1.4-1 2-2.2 2H5.2C4 13.5 3 12.9 3 11.5Zm4.2-3.2 1.3 2.4m1.5-3 1 2.6m1.8-2.1.8 2.3"
      fill="currentColor"
      stroke="var(--parchment)"
      strokeWidth="0.9"
      strokeLinecap="round"
    />
  ),
  // The moon.
  rested: (
    <path
      d="M13.5 3.5a6.5 6.5 0 1 0 3 9.6 5.2 5.2 0 0 1-3-9.6Z"
      fill="currentColor"
    />
  ),
} as const;

/** Colour of a need by how full it is: well, wanting, or in trouble. */
function tone(value: number) {
  if (value >= 60)
    return { bar: "from-[#5f7041] to-[#8a9a5b]", ink: "#5f7041" };
  if (value >= 30)
    return { bar: "from-[#a87a16] to-[#d4a53a]", ink: "#a07a1c" };
  return { bar: "from-[#8e2f25] to-[#c4553a]", ink: "#8e2f25" };
}

/** One need: its sign, a segmented bar that eases to its level, the number. */
function Vital({
  kind,
  label,
  low,
  value,
}: {
  kind: keyof typeof ICONS;
  label: string;
  low: string;
  value: number;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const t = tone(v);
  const danger = v < 25;
  return (
    <div className="flex items-center gap-2" title={`${label}: ${v} of 100`}>
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 bg-[var(--parchment)]"
        style={{ borderColor: t.ink, color: t.ink }}
      >
        <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
          {ICONS[kind]}
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between text-[0.62rem] tracking-[0.12em]">
          <span className="text-[var(--ink-soft)]">{label}</span>
          <span className="font-semibold tabular-nums" style={{ color: t.ink }}>
            {danger ? `${low} · ` : ""}
            {v}
          </span>
        </div>
        <div
          aria-hidden="true"
          className="relative mt-0.5 h-2.5 overflow-hidden rounded-full border border-[var(--line)]/80 bg-[rgba(43,33,24,0.12)] shadow-[inset_0_1px_2px_rgba(43,33,24,0.25)]"
        >
          <div
            className={`h-full rounded-full bg-gradient-to-r ${t.bar} shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-[width] duration-700 ease-out ${danger ? "animate-[vital-low_1.1s_ease-in-out_infinite]" : ""}`}
            style={{ width: `${v}%` }}
          />
          {/* Notches every tenth, so a change reads at a glance. */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), rgba(246,238,219,0.55) calc(10% - 1px) 10%)",
            }}
          />
        </div>
      </div>
    </div>
  );
}

function Toasts() {
  const toasts = useLife((s) => s.toasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 top-24 z-10 flex flex-col items-center gap-1 sm:top-8 max-sm:top-[17rem] short:top-20"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`${card} rounded px-3 py-1 text-xs ${t.bad ? "text-[#8e2f25]" : "text-[var(--ink)]"}`}
        >
          {t.text}
          {t.amount !== undefined && (
            <span
              className={`ml-2 font-semibold ${t.amount > 0 ? "text-[#4f6a2f]" : "text-[#8e2f25]"}`}
            >
              {t.amount > 0 ? "+" : ""}
              {t.amount} d
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

const distance = (metres: number) =>
  metres < 1000
    ? `${Math.round(metres)} m`
    : `${(metres / 1000).toFixed(1)} km`;

/** Across the city in one move: on foot (time, and tiredness) or by litter (denarii). */
function Travel() {
  const open = useLife((s) => s.travelling);
  const life = useLife((s) => s.life);
  const hour = useCity((s) => s.hour);
  if (!open || !life) return null;
  const stops = destinations(life).map((d) => ({
    ...d,
    metres: Math.hypot(d.x - PLAYER.x, d.z - PLAYER.z),
  }));
  const row = (d: (typeof stops)[number]) => {
    const here = d.metres < 15;
    const foot = journey(d.metres, "foot");
    const litter = journey(d.metres, "litter");
    const late = hour + foot.hours >= LAST_HOUR;
    const minutes = Math.max(1, Math.round(foot.hours * 60));
    return (
      <li
        key={d.id}
        className="flex items-center gap-2 border-t border-[var(--line)]/50 py-1.5"
      >
        <div className="min-w-0 flex-1">
          <div className="truncate">{d.name}</div>
          <div className="text-[0.65rem] text-[var(--ink-soft)]">
            {here ? "You are here" : `${distance(d.metres)} · ${minutes} min`}
          </div>
        </div>
        {!here && (
          <>
            <button
              type="button"
              className={`${chip} disabled:opacity-40`}
              disabled={late || life.carrying}
              title="Walk there: it takes the time, and tires you"
              onClick={() => lifeActions.travel(d.id, "foot")}
            >
              Walk
            </button>
            <button
              type="button"
              className={`${chip} disabled:opacity-40`}
              disabled={late || life.carrying || life.denarii < litter.price}
              title="Hire a litter: you rest on the way"
              onClick={() => lifeActions.travel(d.id, "litter")}
            >
              Litter {litter.price} d
            </button>
          </>
        )}
      </li>
    );
  };
  const yours = stops.filter((d) => d.group === "yours");
  const inCity = stops.filter((d) => d.group === "city");
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.25)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="travel-title"
        className={`${card} flex max-h-[85vh] w-full max-w-md flex-col rounded-md px-5 py-4 text-sm text-[var(--ink)]`}
      >
        <div className="flex items-baseline justify-between">
          <h2
            id="travel-title"
            className="font-[family-name:var(--display)] tracking-[0.18em]"
          >
            ACROSS THE CITY
          </h2>
          <button
            type="button"
            className={chip}
            onClick={() => lifeActions.showTravel(false)}
          >
            Close
          </button>
        </div>
        <p className="mt-1 text-xs italic text-[var(--ink-soft)]">
          {life.carrying
            ? "Hand the sack in first: it belongs to the guild."
            : "On foot, the way tires you and makes you hungry as it would; bearers carry you for a fare, and you arrive rested."}
        </p>
        <div className="mt-2 overflow-y-auto pr-1">
          <h3 className="mt-1 text-[0.65rem] tracking-[0.16em] text-[var(--terracotta)]">
            YOUR PLACES
          </h3>
          <ul>{yours.map(row)}</ul>
          <h3 className="mt-3 text-[0.65rem] tracking-[0.16em] text-[var(--terracotta)]">
            THE CITY
          </h3>
          <ul>{inCity.map(row)}</ul>
        </div>
      </div>
    </div>
  );
}

/** In bed until dawn, which comes for the whole city at once. */
function Asleep() {
  const asleep = useLife((s) => s.asleep);
  const hour = useCity((s) => s.hour);
  if (!asleep) return null;
  const minutes = Math.max(
    1,
    Math.ceil(
      ((LAST_HOUR - (worldNow()?.hour ?? hour)) * SECONDS_PER_HOUR) / 60,
    ),
  );
  return (
    <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center bg-[rgba(20,16,12,0.55)] p-4">
      <div
        role="dialog"
        aria-labelledby="asleep-title"
        className={`${card} w-full max-w-xs rounded-md px-5 py-4 text-center text-sm text-[var(--ink)]`}
      >
        <h2
          id="asleep-title"
          className="font-[family-name:var(--display)] tracking-[0.18em]"
        >
          ASLEEP
        </h2>
        <p className="mt-2 italic text-[var(--ink-soft)]">
          Up under the roof, resting. The night comes for the whole city at
          once: dawn in about {minutes} {minutes === 1 ? "minute" : "minutes"}.
        </p>
        <button
          type="button"
          onClick={() => lifeActions.wake()}
          className={`${chip} mt-3`}
        >
          Get up
        </button>
      </div>
    </div>
  );
}

function Summary() {
  const summary = useLife((s) => s.summary);
  const life = useLife((s) => s.life);
  const wheat = useCity((s) => s.economy.index.wheat);
  if (!summary || !life) return null;
  const t = summary.tally;
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.35)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="night-title"
        className={`${card} max-h-full w-full max-w-sm overflow-y-auto rounded-md px-5 py-4 text-sm text-[var(--ink)]`}
      >
        <h2
          id="night-title"
          className="font-[family-name:var(--display)] tracking-[0.18em]"
        >
          NIGHT FALLS
        </h2>
        <p className="mt-2 italic text-[var(--ink-soft)]">
          {summary.home
            ? "You sleep in your own room, up under the roof."
            : "With no room, you sleep under a portico, and wake stiff and cold."}
        </p>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs">
          {(t.sacks > 0 || t.deliveries === 0) && (
            <>
              <dt>Sacks carried</dt>
              <dd>{t.sacks}</dd>
            </>
          )}
          {t.deliveries > 0 && (
            <>
              <dt>Baskets delivered</dt>
              <dd>{t.deliveries}</dd>
            </>
          )}
          <dt>Earned</dt>
          <dd>{t.earned} denarii</dd>
          <dt>Spent</dt>
          <dd>{t.spent} denarii</dd>
          <dt className="font-semibold">In your purse</dt>
          <dd className="font-semibold">{life.denarii} denarii</dd>
        </dl>
        {summary.roomLost && (
          <p className="mt-2 text-xs text-[#8e2f25]">
            Your week's rent is up: the room is let to someone else. Another
            week is {RENT_WEEK} denarii.
          </p>
        )}
        <p className="mt-2 text-xs text-[var(--ink-soft)]">
          A loaf costs {loafPrice(wheat)} denarii this morning.
        </p>
        <button
          type="button"
          onClick={() => lifeActions.dismissSummary()}
          className="mt-4 w-full rounded bg-[var(--terracotta)] px-4 py-1.5 font-[family-name:var(--display)] text-xs tracking-[0.14em] text-[var(--parchment)]"
        >
          A NEW DAY
        </button>
      </div>
    </div>
  );
}

/** A life, while it is lived: who, their purse and needs, and what next. */
export default function LifeHud() {
  const living = useLife((s) => s.living);
  const life = useLife((s) => s.life);
  const walking = useCity((s) => s.walking);
  const wheat = useCity((s) => s.economy.index.wheat);
  const trend = useCity((s) => s.economy.trend.wheat);
  if (!living || !walking || !life) return null;
  const loaf = loafPrice(wheat);
  return (
    <>
      <section
        aria-label="Your life"
        className={`${card} pointer-events-auto absolute left-3 right-[8.75rem] top-3 rounded-lg sm:right-auto sm:w-[19rem] px-3.5 py-3 text-sm text-[var(--ink)] sm:left-6 sm:top-6 short:left-3 short:top-3 short:py-2`}
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--terracotta)] font-[family-name:var(--display)] text-base text-[var(--parchment)] shadow-[inset_0_0_0_2px_rgba(246,238,219,0.5)]"
          >
            {life.character.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-[family-name:var(--display)] text-[0.8rem] tracking-[0.08em]">
              {life.character.name.toUpperCase()}
            </h2>
            <p className="truncate text-[0.65rem] italic text-[var(--ink-soft)]">
              {life.trade ? TRADES[life.trade] : "Newly arrived"}
              {life.room ? " · has a room" : " · no room"}
            </p>
          </div>
          <span
            className="flex shrink-0 items-center gap-1 rounded-full border border-[#a07a1c]/60 bg-[#f3e2b0] py-0.5 pl-0.5 pr-2 font-semibold tabular-nums text-[#5a4410]"
            title="Denarii in your purse"
          >
            <span
              aria-hidden="true"
              className="flex size-5 items-center justify-center rounded-full bg-gradient-to-br from-[#e6bf55] to-[#a07a1c] text-[0.6rem] font-bold text-[#fff6dc]"
            >
              d
            </span>
            {life.denarii}
          </span>
        </div>
        <div className="mt-2.5 grid gap-1.5">
          <Vital kind="fed" label="FED" low="Hungry" value={life.hunger} />
          <Vital
            kind="rested"
            label="RESTED"
            low="Exhausted"
            value={life.energy}
          />
        </div>
        <p className="mt-2 flex items-center justify-between short:hidden text-[0.65rem] text-[var(--ink-soft)]">
          <span>
            {life.bread} {life.bread === 1 ? "loaf" : "loaves"} in your bag
          </span>
          <span title="The price of a loaf at the bakeries today">
            Bread {loaf} d{" "}
            <span
              className={
                trend > 0 ? "text-[#8e2f25]" : trend < 0 ? "text-[#4f6a2f]" : ""
              }
            >
              {trend > 0 ? "▲" : trend < 0 ? "▼" : ""}
            </span>
          </span>
        </p>
        <GoalPointer className="mt-2 border-t border-[var(--line)]/60 pt-2" />
        <div className="mt-1.5 flex items-center gap-1.5">
          <p className="flex-1 text-[0.6rem] text-[var(--ink-soft)]">
            <span className="max-sm:hidden touch:hidden">
              E act · F eat · T travel · M map
            </span>
          </p>
          <button
            type="button"
            className={`${chip} py-0.5 text-[0.65rem]`}
            onClick={() => lifeActions.showTravel(true)}
          >
            Travel
          </button>
          <button
            type="button"
            className={`${chip} py-0.5 text-[0.65rem]`}
            onClick={() => city.openMap(true)}
          >
            Map
          </button>
        </div>
      </section>
      <Toasts />
      <Travel />
      <Asleep />
      <Summary />
    </>
  );
}

/** Start a new life or carry on the one saved. */
export function LifeButtons() {
  const life = useLife((s) => s.life);
  const status = useLife((s) => s.status);
  useEffect(() => lifeActions.connect(), []);
  const btn =
    "mt-2 w-full rounded px-3 py-1.5 font-[family-name:var(--display)] text-xs font-bold tracking-[0.12em] touch:min-h-11 transition-colors";
  if (status !== "online") {
    return (
      <button
        type="button"
        disabled
        className={`${btn} bg-[var(--terracotta)] text-[var(--parchment)] opacity-50`}
        title="Lives are kept on the game server"
      >
        {status === "offline"
          ? "THE CITY IS OUT OF REACH"
          : "REACHING THE CITY…"}
      </button>
    );
  }
  if (!life) {
    return (
      <button
        type="button"
        onClick={() => lifeActions.create(true)}
        className={`${btn} bg-[var(--terracotta)] text-[var(--parchment)] hover:opacity-90`}
      >
        LIVE IN ROME
      </button>
    );
  }
  return (
    <div className="mt-2 flex gap-1">
      <button
        type="button"
        onClick={() => lifeActions.resume()}
        title={`Carry on as ${life.character.name}`}
        className={`${btn} mt-0 flex-1 bg-[var(--terracotta)] text-[var(--parchment)] hover:opacity-90`}
      >
        CONTINUE AS {life.character.name.split(" ")[1]?.toUpperCase() ?? "YOU"}
      </button>
      <button
        type="button"
        className={chip}
        title="Begin a new life (this one is lost)"
        onClick={() => {
          if (
            window.confirm(
              `Leave ${life.character.name}'s life behind for good?`,
            )
          ) {
            lifeActions.forget();
            lifeActions.create(true);
          }
        }}
      >
        New
      </button>
    </div>
  );
}
