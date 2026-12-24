"use client";

import { useEffect, useState } from "react";
import { useCrime } from "../crime/state";
import { STAKES, sum, type Throw, type Thrown } from "../dice/rules";
import { useLife } from "../life/store";
import { serverNow } from "../net/presence";
import { leaveTable, stake, usePlay } from "../play/state";
import { card, chip } from "./styles";
import { Purse } from "./Vitals";

/** The dice tumble this long before they lie still. */
const TUMBLE_MS = 900;

const PIPS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [
    [7, 7],
    [17, 17],
  ],
  3: [
    [7, 7],
    [12, 12],
    [17, 17],
  ],
  4: [
    [7, 7],
    [17, 7],
    [7, 17],
    [17, 17],
  ],
  5: [
    [7, 7],
    [17, 7],
    [12, 12],
    [7, 17],
    [17, 17],
  ],
  6: [
    [7, 6],
    [17, 6],
    [7, 12],
    [17, 12],
    [7, 18],
    [17, 18],
  ],
};

/** A bone die, with the ringed pips the Romans cut. */
function Die({ n, turn }: { n: number; turn: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-9 drop-shadow-[0_2px_3px_rgba(43,33,24,0.35)] short:size-7"
      style={{ transform: `rotate(${turn}deg)` }}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="3.5"
        fill="#f4ecd8"
        stroke="#b49a6c"
      />
      {PIPS[n].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r="2.5" fill="none" stroke="#5a3d28" />
          <circle cx={x} cy={y} r="1.1" fill="#3a2a20" />
        </g>
      ))}
    </svg>
  );
}

function Dice({ dice, rolling }: { dice: Throw; rolling: boolean }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!rolling) return;
    const t = window.setInterval(() => setK((n) => n + 1), 70);
    return () => window.clearInterval(t);
  }, [rolling]);
  return (
    <span
      className="flex gap-1.5"
      role="img"
      aria-label={rolling ? "The dice roll" : dice.join(", ")}
    >
      {dice.map((n, i) => (
        <Die
          // biome-ignore lint/suspicious/noArrayIndexKey: three dice, always the same
          key={i}
          n={rolling ? 1 + ((k * (3 + i) + i * 2 + n) % 6) : n}
          turn={rolling ? (k * (47 + i * 20)) % 360 : (n * 23 + i * 31) % 40}
        />
      ))}
    </span>
  );
}

function Row({
  t,
  best,
  rolling,
}: {
  t: Thrown;
  best: boolean;
  rolling: boolean;
}) {
  return (
    <li
      className={`flex items-center gap-3 border-b border-[var(--line)]/50 px-2 py-1.5 ${best && !rolling ? "rounded bg-[#e9d9a8]/70" : ""}`}
    >
      <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
      <Dice dice={t.dice} rolling={rolling} />
      <span className="w-14 text-right text-xs tabular-nums">
        {rolling ? (
          "…"
        ) : (
          <>
            <b className="block text-sm">{sum(t.dice)}</b>
            {t.won === 0
              ? "even"
              : `${t.won > 0 ? "+" : "−"}${Math.abs(t.won)} d`}
          </>
        )}
      </span>
    </li>
  );
}

/** At a tavern's table: the stakes, the throw, and who took it. */
export default function DiceTable() {
  const table = usePlay((s) => s.table);
  const on = usePlay((s) => s.mode === "table");
  const tavern = usePlay((s) => s.tavern);
  const living = useLife((s) => s.living);
  const life = useLife((s) => s.life);
  const purse = useCrime((s) => s.purse);
  const [, tick] = useState(0);
  const [rolled, setRolled] = useState(0);
  const last = table?.last ?? null;

  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(t);
  }, [on]);
  useEffect(() => {
    if (!last) return;
    setRolled(last.at);
    const t = window.setTimeout(() => setRolled(0), TUMBLE_MS);
    return () => window.clearTimeout(t);
  }, [last]);
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") leaveTable();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [on]);

  if (!on || !table) return null;
  const denarii = living && life ? life.denarii : purse;
  const seconds = table.at
    ? Math.max(0, Math.ceil((table.at - serverNow()) / 1000))
    : 0;
  const name = living ? life?.character.name : "You";
  const mine = table.seats.find((s) => s.name === name);
  const rolling = !!last && rolled === last.at;
  const others = table.seats.filter((s) => s !== mine);
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.25)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dice-title"
        className={`${card} flex max-h-full w-full max-w-md flex-col overflow-y-auto rounded-md px-5 py-4 text-sm text-[var(--ink)] short:max-w-2xl`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="dice-title"
            className="min-w-0 flex-1 font-[family-name:var(--display)] tracking-[0.18em]"
          >
            DICE
            <span className="block truncate font-sans text-xs tracking-normal text-[var(--ink-soft)]">
              {tavern}
            </span>
          </h2>
          <Purse denarii={denarii} />
          <button type="button" className={chip} onClick={leaveTable}>
            Leave
          </button>
        </div>
        <div aria-live="polite" className="mt-3 min-h-[7.5rem]">
          {last ? (
            <ul>
              {last.thrown.map((t) => (
                <Row
                  key={t.id}
                  t={t}
                  best={t.id === last.winner}
                  rolling={rolling}
                />
              ))}
            </ul>
          ) : (
            <p className="leading-relaxed text-[var(--ink-soft)]">
              Three dice each, and the highest throw takes the stakes. You play
              against whoever is at the table; alone, against the taverner.
            </p>
          )}
        </div>
        <p className="mt-2 font-semibold tabular-nums">
          {table.at
            ? `${
                mine ? `You have ${mine.stake} down` : "Put your stake down"
              }${others.length ? `, ${others.map((s) => `${s.name} ${s.stake}`).join(", ")}` : ""}. The throw is in ${seconds}`
            : "What will you put on the next throw?"}
        </p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {STAKES.map((n) => (
            <button
              key={n}
              type="button"
              disabled={denarii < n || !!mine || rolling}
              onClick={() => stake(n)}
              className="rounded bg-[var(--terracotta)] px-2 py-2 font-semibold text-[var(--parchment)] hover:opacity-90 disabled:opacity-35 touch:min-h-11"
            >
              {n} d
            </button>
          ))}
        </div>
        {denarii < 1 && (
          <p className="mt-2 text-xs text-[var(--ink-soft)]">
            Your purse is empty. Catch some fish for the fishmonger on the quay,
            or win a race.
          </p>
        )}
      </div>
    </div>
  );
}
