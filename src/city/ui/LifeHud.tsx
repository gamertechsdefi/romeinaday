"use client";

import { useEffect } from "react";
import { openPanel, useCrime } from "../crime/state";
import { SECONDS_PER_HOUR } from "../life/clock";
import { canRide, journey, loafPrice, RENT_WEEK, TRADES } from "../life/model";
import { lifeActions, useLife, worldNow } from "../life/store";
import { destinations } from "../life/travel";
import { city, useCity } from "../state/store";
import { useTouch } from "../walk/input";
import { PLAYER } from "../walk/player";
import { LAST_HOUR } from "../world/sun";
import GoalPointer from "./GoalPointer";
import Line from "./Line";
import Sheet from "./Sheet";
import { card, chip } from "./styles";
import { Purse, Vital } from "./Vitals";

function Toasts() {
  const toasts = useLife((s) => s.toasts);
  // Below the wanted panel, when that is there.
  const wanted = useCrime(
    (s) =>
      s.stars > 0 ||
      !!s.hand ||
      !!s.fight ||
      s.downed ||
      s.beaten > 0 ||
      s.cells > 0,
  );
  const touch = useTouch();
  if (touch) {
    const t = toasts.at(-1);
    return t ? (
      <Line key={t.id} rank="word" bad={t.bad} ms={3500}>
        <span>{t.text}</span>
        {t.amount !== undefined && (
          <strong className="shrink-0 tabular-nums">
            {t.amount > 0 ? "+" : ""}
            {t.amount} d
          </strong>
        )}
      </Line>
    ) : null;
  }
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center gap-1 ${wanted ? "top-[23rem] sm:top-44 sm:pl-[20.5rem] sm:pr-[13rem] short:top-36" : "top-24 sm:top-8 max-sm:top-[17rem] short:top-20"}`}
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
  const rides = canRide(life);
  const row = (d: (typeof stops)[number]) => {
    const here = d.metres < 15;
    const foot = journey(d.metres, "foot", rides);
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
              title={
                rides
                  ? "Ride there: quicker, and it does not tire you"
                  : "Walk there: it takes the time, and tires you"
              }
              onClick={() => lifeActions.travel(d.id, "foot")}
            >
              {rides ? "Ride" : "Walk"}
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
    <Sheet
      titleId="travel-title"
      onClose={() => lifeActions.showTravel(false)}
      className="max-w-md touch:max-w-none"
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
          : rides
            ? "On your horse the way is short and does not tire you; bearers carry you for a fare."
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
    </Sheet>
  );
}

/** The box under the bed: what is in it can't be taken from the purse. */
function Strongbox() {
  const open = useLife((s) => s.boxOpen);
  const life = useLife((s) => s.life);
  if (!open || !life) return null;
  const move = (amount: number) =>
    lifeActions.act({ type: "strongbox", amount });
  const btn = `${chip} disabled:opacity-40 touch:min-h-11`;
  return (
    <Sheet
      titleId="box-title"
      onClose={() => lifeActions.showBox(false)}
      className="max-w-sm overflow-y-auto touch:max-w-none"
    >
      <div className="flex items-baseline justify-between">
        <h2
          id="box-title"
          className="font-[family-name:var(--display)] tracking-[0.18em]"
        >
          YOUR STRONGBOX
        </h2>
        <button
          type="button"
          className={chip}
          onClick={() => lifeActions.showBox(false)}
        >
          Close
        </button>
      </div>
      <p className="mt-1 text-xs italic text-[var(--ink-soft)]">
        Whatever happens to you in the street, this stays here.
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-center">
        <div className="rounded border border-[var(--line)] py-2">
          <dt className="text-xs text-[var(--ink-soft)]">In your purse</dt>
          <dd className="text-xl font-semibold tabular-nums">
            {life.denarii} d
          </dd>
        </div>
        <div className="rounded border border-[var(--line)] py-2">
          <dt className="text-xs text-[var(--ink-soft)]">In the box</dt>
          <dd className="text-xl font-semibold tabular-nums">{life.box} d</dd>
        </div>
      </dl>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
        <button
          type="button"
          className={btn}
          disabled={life.denarii < 10}
          onClick={() => move(10)}
        >
          Put in 10
        </button>
        <button
          type="button"
          className={btn}
          disabled={life.box < 10}
          onClick={() => move(-10)}
        >
          Take out 10
        </button>
        <button
          type="button"
          className={btn}
          disabled={life.denarii < 1}
          onClick={() => move(life.denarii)}
        >
          Put in all
        </button>
        <button
          type="button"
          className={btn}
          disabled={life.box < 1}
          onClick={() => move(-life.box)}
        >
          Take out all
        </button>
      </div>
    </Sheet>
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
    <div className="pointer-events-auto fixed inset-0 z-10 flex items-center justify-center bg-[rgba(20,16,12,0.55)] p-4">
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
          You are resting. The night comes for the whole city at once: dawn in
          about {minutes} {minutes === 1 ? "minute" : "minutes"}.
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
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.35)] p-4">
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
            ? "You sleep in your own bed."
            : "You were not in bed: you sleep where you are, and wake stiff and cold."}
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
            {life.box > 0 &&
              ` Your strongbox, with ${life.box} denarii, is kept for you until you rent again.`}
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
  const guest = useLife((s) => s.username === null);
  const health = useCrime((s) => s.health);
  const touch = useTouch();
  if (!living || !walking || !life) return null;
  const loaf = loafPrice(wheat);
  return (
    <>
      {/* By touch, PhoneHud.tsx. */}
      {!touch && (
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
                {life.room ? " · has a second room" : ""}
              </p>
            </div>
            <Purse denarii={life.denarii} />
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
            <div className="col-span-2">
              <Vital kind="health" label="HEALTH" low="DYING" value={health} />
            </div>
            <Vital kind="fed" label="FED" low="HUNGRY" value={life.hunger} />
            <Vital
              kind="rested"
              label="RESTED"
              low="TIRED"
              value={life.energy}
            />
          </div>
          <p className="mt-2 flex items-center justify-between short:hidden text-[0.65rem] text-[var(--ink-soft)]">
            <span>
              {life.bread} {life.bread === 1 ? "loaf" : "loaves"}
              {life.box > 0
                ? ` · ${life.box} d in your strongbox`
                : " in your bag"}
            </span>
            <span title="The price of a loaf at the bakeries today">
              Bread {loaf} d{" "}
              <span
                className={
                  trend > 0
                    ? "text-[#8e2f25]"
                    : trend < 0
                      ? "text-[#4f6a2f]"
                      : ""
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
                E act · F eat · B bag · T travel · M map
              </span>
            </p>
            {guest && (
              <button
                type="button"
                className={`${chip} border-[var(--terracotta)] py-0.5 text-[0.65rem] max-sm:!px-2 text-[var(--terracotta)]`}
                title="Take a name and password, to carry on from any device"
                onClick={() => lifeActions.showAccount("save")}
              >
                Save
              </button>
            )}
            <button
              type="button"
              className={`${chip} py-0.5 text-[0.65rem] max-sm:!px-2`}
              onClick={() => openPanel("bag")}
            >
              Bag
            </button>
            <button
              type="button"
              className={`${chip} py-0.5 text-[0.65rem] max-sm:!px-2`}
              onClick={() => lifeActions.showTravel(true)}
            >
              Travel
            </button>
            <button
              type="button"
              className={`${chip} py-0.5 text-[0.65rem] max-sm:!px-2`}
              onClick={() => city.openMap(true)}
            >
              Map
            </button>
          </div>
        </section>
      )}
      <Toasts />
      <Travel />
      <Strongbox />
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
