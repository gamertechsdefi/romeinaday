"use client";

import { useState } from "react";
import {
  dateOf,
  englishDate,
  latinDate,
  seaState,
  weekdayName,
} from "../economy/calendar";
import {
  CATALOGUE,
  DOLE_RECIPIENTS,
  GOODS,
  GUILDS,
  KG_PER_ARMY_MODIUS,
  KG_PER_MODIUS,
  LABOURER_WAGE,
  POPULATION,
  RATION_MODII_PER_DAY,
  WAGES,
  WORKS,
} from "../economy/data";
import {
  DAILY_NEED,
  type Economy,
  type HistoryPoint,
} from "../economy/simulate";
import { city, useCity } from "../state/store";
import { card, chip } from "./styles";

const fmt = (n: number) => Math.round(n).toLocaleString("en-GB");
const thousands = (n: number) =>
  n >= 1e6
    ? `${(n / 1e6).toFixed(1)} million`
    : n >= 10_000
      ? `${fmt(n / 1000)},000`
      : fmt(n);

type Tab = "grain" | "market" | "city";

/** Grain in store over recent days, in days of bread, against the stock needed. */
function StockChart({ history }: { history: HistoryPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 320;
  const H = 86;
  const pad = { l: 4, r: 52, t: 8, b: 14 };
  const n = history.length;
  if (n < 2) return null;
  const days = (v: number) => v / DAILY_NEED;
  const max =
    Math.max(...history.map((p) => Math.max(days(p.horrea), days(p.target)))) *
    1.08;
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const line = (get: (p: HistoryPoint) => number) =>
    history
      .map(
        (p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(get(p)).toFixed(1)}`,
      )
      .join("");
  const last = history[n - 1];
  const h = hover === null ? null : history[hover];

  return (
    <figure className="mt-2">
      <figcaption className="flex items-baseline justify-between text-[0.68rem] text-[var(--ink-soft)]">
        <span>Grain in store, in days of the city’s bread</span>
        <span className="tabular-nums">
          {h
            ? `${englishDate(dateOf(h.day))}: ${fmt(days(h.horrea))} days · wheat ${fmt(h.wheat)} d.`
            : `last ${n} days`}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 w-full touch-none select-none"
        role="img"
        aria-label={`Grain in store over the last ${n} days: now ${fmt(days(last.horrea))} days of supply, against ${fmt(days(last.target))} needed.`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1));
          setHover(Math.min(n - 1, Math.max(0, i)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <line
          x1={pad.l}
          x2={W - pad.r}
          y1={y(0)}
          y2={y(0)}
          stroke="var(--line)"
          strokeWidth={1}
        />
        {/* The stock the prefect aims for: a reference, not a series. */}
        <path
          d={line((p) => days(p.target))}
          fill="none"
          stroke="#a8977a"
          strokeWidth={1.25}
          strokeDasharray="3 3"
        />
        <path
          d={line((p) => days(p.horrea))}
          fill="none"
          stroke="var(--terracotta)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <text
          x={W - pad.r + 5}
          y={y(days(last.horrea)) + 3}
          fontSize={9}
          fill="var(--ink)"
        >
          in store
        </text>
        <text
          x={W - pad.r + 5}
          y={y(days(last.target)) + 3}
          fontSize={9}
          fill="var(--ink-soft)"
        >
          needed
        </text>
        <text x={pad.l} y={H - 2} fontSize={8.5} fill="var(--ink-soft)">
          {englishDate(dateOf(history[0].day)).replace(/ AD \d+$/, "")}
        </text>
        <text
          x={W - pad.r}
          y={H - 2}
          fontSize={8.5}
          fill="var(--ink-soft)"
          textAnchor="end"
        >
          today
        </text>
        {hover !== null && h && (
          <>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={pad.t}
              y2={y(0)}
              stroke="var(--ink-soft)"
              strokeWidth={0.75}
            />
            <circle
              cx={x(hover)}
              cy={y(days(h.horrea))}
              r={4}
              fill="var(--terracotta)"
              stroke="var(--card)"
              strokeWidth={2}
            />
          </>
        )}
      </svg>
    </figure>
  );
}

function Row({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="flex items-baseline gap-2 py-1">
      <dt className="min-w-0 flex-1 text-[var(--ink-soft)]">
        {label}
        {note && <span className="block text-[0.68rem] italic">{note}</span>}
      </dt>
      <dd className="shrink-0 tabular-nums text-[var(--ink)]">{value}</dd>
    </div>
  );
}

function Grain({ e }: { e: Economy }) {
  const t = e.today;
  const onRiver = e.transit.reduce((a, b) => a + b, 0);
  const daysInStore = e.horrea / DAILY_NEED;
  const served = t.dole / RATION_MODII_PER_DAY;
  return (
    <>
      <p className="text-xs leading-relaxed text-[var(--ink)]">
        Rome eats about {thousands(DAILY_NEED * 365)} modii of wheat a year,
        some {fmt(Math.round((DAILY_NEED * 365 * KG_PER_MODIUS) / 1e7) * 1e4)}{" "}
        tonnes. As Josephus put it, Africa fed the city for eight months of the
        year and Egypt for four. It comes as tax in kind, by sea, while the sea
        is open.
      </p>
      <dl className="mt-2 divide-y divide-[var(--line)]/50 text-xs">
        <Row
          label="Ships in at Portus today"
          note={
            t.storm
              ? "A storm kept most of the fleet in harbour"
              : t.ships
                ? `${t.africa} from Africa, ${t.egypt} from Alexandria`
                : seaState(e.date)
          }
          value={fmt(t.ships)}
        />
        <Row label="Landed at Portus" value={`${thousands(t.landed)} modii`} />
        <Row
          label="On the river"
          note="Barges are towed three days upstream"
          value={`${thousands(onRiver)} modii`}
        />
        <Row
          label="Unloaded at the Emporium"
          value={`${thousands(t.delivered)} modii`}
        />
        <Row
          label="In the city’s granaries"
          note={`${fmt(daysInStore)} days of bread; the prefect wants ${fmt(e.target / DAILY_NEED)}`}
          value={`${thousands(e.horrea)} modii`}
        />
        <Row
          label="Baked for the free dole"
          note={`A loaf for each of ${fmt(served)} registered citizens`}
          value={`${thousands(t.dole)} modii`}
        />
        <Row
          label="Milled for the markets"
          value={`${thousands(t.market)} modii`}
        />
        {t.shortfall > 0 && (
          <Row
            label="Short today"
            note="Bread is scarce; queues lengthen at the steps"
            value={`${thousands(t.shortfall)} modii`}
          />
        )}
      </dl>
      <StockChart history={e.history} />
      <h3 className="mt-3 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.16em] text-[var(--terracotta)] uppercase">
        Who keeps Rome fed
      </h3>
      <ul className="mt-1 space-y-1 text-xs text-[var(--ink)]">
        {GUILDS.map((g) => (
          <li key={g.latin}>
            <span className="italic">{g.latin}</span>, {g.english.toLowerCase()}
            : {g.job}.
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[0.68rem] italic text-[var(--ink-soft)]">
        By Constantine’s time most of these trades were hereditary: a baker’s
        son had to be a baker.
      </p>
    </>
  );
}

const ARROW = { 1: "▲", 0: "", [-1]: "▼" } as const;
const MOVED = { 1: "rising", 0: "steady", [-1]: "falling" } as const;

function Market({ e }: { e: Economy }) {
  const wheat = 100 * e.index.wheat;
  const wine = 8 * e.index.wine;
  const oil = 12 * e.index.oil;
  return (
    <>
      <p className="text-xs leading-relaxed text-[var(--ink)]">
        Prices in denarii, the unit of account. The Edict figure is Diocletian’s
        legal maximum of AD 301, widely ignored; today’s follows what is in
        store.
      </p>
      <table className="mt-2 w-full text-xs">
        <thead>
          <tr className="text-left text-[0.65rem] text-[var(--ink-soft)]">
            <th className="py-1 font-normal">Good</th>
            <th className="py-1 text-right font-normal">Edict</th>
            <th className="py-1 text-right font-normal">Today</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]/50">
          {GOODS.map((g) => {
            const dir = e.trend[g.id];
            return (
              <tr key={g.id}>
                <td className="py-1 text-[var(--ink)]">
                  {g.name}
                  <span className="block text-[0.65rem] text-[var(--ink-soft)]">
                    per {g.unit}
                  </span>
                </td>
                <td className="py-1 text-right tabular-nums text-[var(--ink-soft)]">
                  {g.edict}
                </td>
                <td className="py-1 text-right tabular-nums text-[var(--ink)]">
                  <span className="sr-only">{MOVED[dir]}, </span>
                  <span
                    aria-hidden="true"
                    className="mr-1 text-[0.6rem] text-[var(--ink-soft)]"
                  >
                    {ARROW[dir]}
                  </span>
                  {(g.edict * e.index[g.id]).toFixed(g.edict < 20 ? 1 : 0)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3 className="mt-3 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.16em] text-[var(--terracotta)] uppercase">
        A day’s pay
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-[var(--ink)]">
        A labourer earns {LABOURER_WAGE} denarii a day, with his meals. Today
        that buys {((LABOURER_WAGE / wheat) * KG_PER_ARMY_MODIUS).toFixed(1)} kg
        of wheat, or {(LABOURER_WAGE / wine).toFixed(1)} sextarii of ordinary
        wine, or {(LABOURER_WAGE / oil).toFixed(1)} of oil. A family without the
        dole lived close to the edge.
      </p>
      <dl className="mt-2 divide-y divide-[var(--line)]/50 text-xs">
        {WAGES.map((w) => (
          <div key={w.trade} className="flex items-baseline gap-2 py-1">
            <dt className="min-w-0 flex-1 text-[var(--ink)]">
              {w.trade}{" "}
              <span className="italic text-[var(--ink-soft)]">{w.latin}</span>
            </dt>
            <dd className="shrink-0 text-right tabular-nums text-[var(--ink-soft)]">
              {w.pay}
            </dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-3 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.16em] text-[var(--terracotta)] uppercase">
        Money
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-[var(--ink)]">
        Constantine’s gold <span className="italic">solidus</span>, struck at 72
        to the pound, is the coin of the rich and of taxes. Everyday buying is
        done in small bronze. In the Edict a pound of gold is 72,000 denarii, so
        a solidus about 1,000: forty days of a labourer’s pay. The price of gold
        in denarii kept rising after 301.
      </p>
    </>
  );
}

function City({ e }: { e: Economy }) {
  return (
    <>
      <dl className="divide-y divide-[var(--line)]/50 text-xs">
        <Row
          label="People"
          note="Estimates run from half a million to a million"
          value={`about ${fmt(POPULATION)}`}
        />
        <Row
          label="On the bread dole"
          note="Free daily bread, with pork, oil and cheap wine"
          value={`about ${fmt(DOLE_RECIPIENTS)}`}
        />
      </dl>
      <h3 className="mt-3 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.16em] text-[var(--terracotta)] uppercase">
        As the Regionary Catalogues count it
      </h3>
      <dl className="mt-1 divide-y divide-[var(--line)]/50 text-xs">
        {CATALOGUE.map((c) => (
          <Row
            key={c.latin}
            label={`${c.what} (${c.latin})`}
            value={fmt(c.count)}
          />
        ))}
      </dl>
      <h3 className="mt-3 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.16em] text-[var(--terracotta)] uppercase">
        Laws of the street
      </h3>
      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--ink)]">
        <li>
          Wheeled carts are barred from the city from sunrise to the tenth hour,
          except for building work. Watch the roads fill with carts late in the
          day.
        </li>
        <li>
          From 7 March 321, by Constantine’s law, the day of the Sun is a day of
          rest for the city’s workshops.
        </li>
        <li>
          On days of games the Circus Maximus seats a vast crowd, and the
          streets thin out.
        </li>
      </ul>
      <h3 className="mt-3 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.16em] text-[var(--terracotta)] uppercase">
        Building under way
      </h3>
      <ul className="mt-1 space-y-1 text-xs text-[var(--ink)]">
        {WORKS.map((w) => (
          <li key={w.name}>
            {w.name}: <span className="text-[var(--ink-soft)]">{w.note}</span>
          </li>
        ))}
      </ul>
      {e.day > 0 && (
        <p className="mt-3 text-[0.68rem] italic text-[var(--ink-soft)]">
          Since your visit began: {fmt(e.totals.ships)} ships,{" "}
          {thousands(e.totals.landed)} modii landed, {thousands(e.totals.dole)}{" "}
          baked for the dole.
        </p>
      )}
    </>
  );
}

/** The city's economy: the grain supply, the markets and the people. */
export default function EconomyPanel() {
  const open = useCity((s) => s.economyOpen);
  const walking = useCity((s) => s.walking);
  const e = useCity((s) => s.economy);
  const [tab, setTab] = useState<Tab>("grain");
  if (!open) return null;
  const t = e.today;

  return (
    <aside
      aria-label="The economy of Rome"
      className={`${card} pointer-events-auto absolute inset-x-2 bottom-2 flex max-h-[60vh] flex-col rounded-lg sm:inset-x-auto sm:bottom-auto sm:right-6 sm:w-[23rem] short:bottom-3 short:right-3 short:top-3 short:z-10 short:max-h-none ${
        // On foot the minimap holds the top right corner.
        walking
          ? "sm:top-[16rem] sm:max-h-[calc(100dvh-22rem)]"
          : "sm:top-28 sm:max-h-[calc(100dvh-13rem)]"
      }`}
    >
      <div className="flex items-start gap-3 px-5 pt-4">
        <div className="min-w-0 flex-1">
          <p className="font-[family-name:var(--display)] text-[0.68rem] tracking-[0.2em] text-[var(--terracotta)] uppercase">
            {walking ? "Acta Diurna · The day's notices" : "Annona · Oeconomia"}
          </p>
          <h2 className="mt-1 text-2xl leading-tight text-[var(--ink)]">
            {walking ? "Prices and news" : "The economy of Rome"}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => city.openEconomy(false)}
          aria-label="Close"
          title="Close"
          className="-mr-2 -mt-1 rounded px-2 py-1 text-xl leading-none text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
        >
          ×
        </button>
      </div>

      <div className="mx-5 mt-3 border-y border-[var(--line)]/60 py-2 text-xs">
        <p className="text-[var(--ink)]">
          <span className="italic">{latinDate(e.date)}</span> ·{" "}
          {weekdayName(e.date)}
        </p>
        <p className="text-[var(--ink-soft)]">
          {englishDate(e.date)}
          {t.festival ? ` · ${t.festival}` : ""}
          {t.rest ? " · a day of rest" : ""}
        </p>
        {/* In the streets the days pass as they will: no skipping ahead. */}
        <div
          className={`mt-2 items-center gap-2 ${walking ? "hidden" : "flex"}`}
        >
          <button
            type="button"
            className={chip}
            onClick={() => city.passDays(1)}
          >
            Next day
          </button>
          <button
            type="button"
            className={chip}
            onClick={() => city.passDays(30)}
          >
            A month on
          </button>
          <span className="ml-auto text-[0.65rem] text-[var(--ink-soft)]">
            or let the day pass ▶
          </span>
        </div>
      </div>

      <div role="tablist" className="mx-5 mt-2 flex gap-1 text-xs">
        {(
          [
            ["grain", "Grain"],
            ["market", "Market"],
            ["city", "City"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded px-2.5 py-1 transition-colors ${
              tab === id
                ? "bg-[var(--terracotta)] text-[var(--parchment)]"
                : "text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
        {tab === "grain" && <Grain e={e} />}
        {tab === "market" && <Market e={e} />}
        {tab === "city" && <City e={e} />}
      </div>
    </aside>
  );
}
