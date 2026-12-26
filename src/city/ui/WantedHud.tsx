"use client";

import { BEATEN_TO, justice, LEAF, RANKS, SAFE } from "../crime/rules";
import { useCrime } from "../crime/state";
import { useLife } from "../life/store";
import { useCity } from "../state/store";
import { useTouch } from "../walk/input";
import Line, { LineBar } from "./Line";
import { card } from "./styles";

const POINTS = Array.from({ length: 10 }, (_, i) => {
  const a = (i * Math.PI) / 5 - Math.PI / 2;
  const r = i % 2 ? 4.2 : 9.2;
  return `${(10 + r * Math.cos(a)).toFixed(2)},${(10.6 + r * Math.sin(a)).toFixed(2)}`;
}).join(" ");

/** One star of five; those on blink while the watch has lost sight of them. */
export function Star({
  on,
  seen,
  className = "size-7",
}: {
  on: boolean;
  seen: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`${className} ${on ? "drop-shadow-[0_1px_1px_rgba(43,33,24,0.45)]" : ""} ${on && !seen ? "animate-[vital-low_1.1s_ease-in-out_infinite]" : ""}`}
      aria-hidden="true"
    >
      <polygon
        points={POINTS}
        fill={on ? "#e0a21f" : "rgba(43,33,24,0.1)"}
        stroke={on ? "#6b3a1c" : "rgba(43,33,24,0.3)"}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const LAW = {
  jail: "Caught, you go to the cells",
  beating: "They will beat you half dead",
  death: "They will kill you",
};

function Health({ name, left }: { name: string; left: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 truncate">
        {name}
        <span className="sr-only">: {left}% health</span>
      </span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-[rgba(43,33,24,0.15)]">
        <span
          className="block h-full rounded-full bg-[#8e2f25] transition-[width]"
          style={{ width: `${left}%` }}
        />
      </span>
    </div>
  );
}

/** Wanted by the city watch: how much, and what to do about it. */
export default function WantedHud() {
  const ready = useCity((s) => s.walking && s.walkReady && !s.landing);
  const map = useCity((s) => s.mapOpen);
  const living = useLife((s) => s.living);
  const loot = useLife((s) => (s.living ? (s.life?.loot ?? 0) : 0));
  const stars = useCrime((s) => s.stars);
  const seen = useCrime((s) => s.seen);
  const hiding = useCrime((s) => s.hiding);
  const crowd = useCrime((s) => s.crowd);
  const downed = useCrime((s) => s.downed);
  const beaten = useCrime((s) => s.beaten);
  const health = useCrime((s) => (s.beaten > 0 ? s.health : 0));
  const cells = useCrime((s) => s.cells);
  const task = useCrime((s) => s.task);
  const hand = useCrime((s) => s.hand);
  const note = useCrime((s) => s.note);
  const fight = useCrime((s) => s.fight);
  const died = useCrime((s) => s.died);
  const touch = useTouch();
  if (!ready) return null;
  const law = justice(stars * LEAF);
  const line = hiding
    ? "Hidden: keep still until they give up"
    : crowd
      ? "Lost in the crowd: they won't look for you here"
      : seen
        ? "The watch can see you: run!"
        : "Out of sight: stay that way";
  const lines = touch && !died && (
    <>
      {hand && (
        <Line rank="hand" fixed bad>
          <strong>{hand} has a hand in your purse: move away!</strong>
        </Line>
      )}
      {beaten > 0 && (
        <Line rank="dying" fixed bad>
          <span>
            <strong>Left for dead: {beaten}</strong>
            <br />
            Keep still until you have {SAFE} health
          </span>
          <LineBar
            share={Math.max(
              0,
              Math.min(1, (health - BEATEN_TO) / (SAFE - BEATEN_TO)),
            )}
            colour="#a9c06a"
          />
        </Line>
      )}
      {downed && (
        <Line rank="held" fixed bad>
          Knocked down: the watch is taking you to the cells
        </Line>
      )}
      {cells > 0 && (
        <Line rank="held" fixed>
          In the cells · out in {cells}
        </Line>
      )}
      {task && (
        <Line key={task.label} rank="task" fixed>
          <span>{task.label}</span>
          <LineBar seconds={task.seconds} />
        </Line>
      )}
      {note && (
        <Line key={note} rank="word" ms={3200}>
          {note}
        </Line>
      )}
      {fight && (
        <Line rank="fight" fixed>
          <span className="max-w-32 truncate">{fight.name}</span>
          <LineBar share={fight.left / 100} colour="#e0694f" />
        </Line>
      )}
      {/* The stars themselves are under the health bar. Said again whenever
          it changes, and then out of the way. */}
      {stars > 0 && !downed && (
        <Line
          key={`${stars}${line}`}
          rank="wanted"
          ms={5000}
          bad={seen && !hiding}
        >
          <span>
            <strong>{line}</strong>
            {law !== "jail" && (
              <>
                <br />
                {LAW[law]}
              </>
            )}
          </span>
        </Line>
      )}
    </>
  );
  return (
    <>
      {lines}
      <div
        className={`pointer-events-none absolute inset-x-0 top-6 z-10 flex flex-col items-center gap-1.5 px-3 sm:pl-[20.5rem] sm:pr-[13rem] short:top-3 ${living ? "short:pl-[27rem]" : "short:pl-[20.5rem]"} short:pr-[8.5rem] ${living ? "max-sm:top-[17rem]" : "max-sm:top-[11.5rem]"} ${map || touch ? "hidden" : ""}`}
        aria-live="polite"
      >
        {hand && (
          <p className="animate-pulse rounded-lg border-2 border-[#8e2f25] bg-[var(--card)] px-4 py-2 text-center text-sm font-semibold text-[#8e2f25] shadow-lg">
            {hand} has a hand in your purse: move away!
          </p>
        )}
        {fight && !died && (
          <div
            className={`${card} flex w-56 flex-col gap-1 rounded-lg px-3 py-1.5 text-xs text-[var(--ink)]`}
          >
            <Health name={fight.name} left={fight.left} />
          </div>
        )}
        {downed && (
          <div className={`${card} rounded-lg px-4 py-2 text-center text-sm`}>
            <h2 className="font-[family-name:var(--display)] tracking-[0.14em] text-[#8e2f25]">
              KNOCKED DOWN
            </h2>
            <p className="text-xs text-[var(--ink)]">
              The watch is taking you to the cells
            </p>
          </div>
        )}
        {beaten > 0 && !died && (
          <div
            className={`${card} w-64 max-w-full rounded-lg px-4 py-2 text-center text-[var(--ink)] ring-2 ring-[#8e2f25]`}
          >
            <h2 className="font-[family-name:var(--display)] text-sm tracking-[0.14em] text-[#8e2f25]">
              LEFT FOR DEAD
            </h2>
            <p className="text-xs">
              Keep still until you have {SAFE} health, or you die
            </p>
            <p aria-hidden="true" className="text-2xl font-bold tabular-nums">
              {beaten}
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-[rgba(43,33,24,0.15)]">
              <div
                className="h-full rounded-full bg-[#5f7041] transition-[width]"
                style={{
                  width: `${Math.max(0, Math.min(100, (100 * (health - BEATEN_TO)) / (SAFE - BEATEN_TO)))}%`,
                }}
              />
            </div>
          </div>
        )}
        {cells > 0 && (
          <div
            className={`${card} rounded-lg px-4 py-2 text-center text-[var(--ink)]`}
          >
            <h2 className="font-[family-name:var(--display)] text-sm tracking-[0.14em]">
              IN THE CELLS
            </h2>
            <p className="text-xs tabular-nums">
              Out in {cells} {cells === 1 ? "second" : "seconds"}
            </p>
          </div>
        )}
        {stars > 0 && !downed && (
          <div
            className={`${card} rounded-lg px-4 py-1.5 text-center text-[var(--ink)]`}
          >
            <div
              role="img"
              aria-label={`Wanted: ${stars} of 5 stars`}
              className="flex justify-center gap-0.5"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} on={n <= stars} seen={seen} />
              ))}
            </div>
            <p className="font-[family-name:var(--display)] text-[0.7rem] tracking-[0.12em]">
              {RANKS[stars].toUpperCase()}
            </p>
            <p
              className={`text-[0.7rem] ${law === "jail" ? "text-[var(--ink-soft)]" : "font-semibold text-[#8e2f25]"}`}
            >
              {LAW[law]}
            </p>
            <p
              className={`mt-0.5 text-xs ${seen && !hiding ? "font-semibold text-[#8e2f25]" : ""}`}
            >
              {line}
            </p>
            {loot > 0 && (
              <p className="text-[0.65rem] text-[var(--ink-soft)]">
                {loot} stolen denarii: yours if you get away
              </p>
            )}
          </div>
        )}
        {note && (
          <p
            className={`${card} rounded px-3 py-1 text-center text-xs text-[var(--ink)]`}
          >
            {note}
          </p>
        )}
      </div>
      {task && !touch && (
        <div className="pointer-events-none absolute inset-x-0 bottom-36 flex justify-center px-4">
          <div
            className={`${card} w-60 rounded-lg px-3 py-2 text-center text-xs text-[var(--ink)]`}
          >
            {task.label}
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[rgba(43,33,24,0.15)]">
              <div
                className="h-full origin-left rounded-full bg-[var(--terracotta)]"
                style={{
                  animation: `fill-up ${task.seconds}s linear forwards`,
                }}
              />
            </div>
          </div>
        </div>
      )}
      {died && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-end justify-center bg-[rgba(20,16,12,0.45)] p-4 pb-[18vh]">
          <div
            role="alert"
            className={`${card} w-full max-w-xs rounded-md px-5 py-4 text-center text-sm text-[var(--ink)]`}
          >
            <h2 className="font-[family-name:var(--display)] tracking-[0.18em]">
              YOU ARE DEAD
            </h2>
            <p className="mt-2">
              {died.by === "Your wounds"
                ? "You died of your wounds"
                : `${died.by} killed you`}
            </p>
            <p className="mt-1 text-[#8e2f25]">
              {died.denarii || died.bread
                ? `You lost all you carried: ${died.denarii} denarii${died.bread ? ` and ${died.bread} ${died.bread === 1 ? "loaf" : "loaves"}` : ""}`
                : "Whatever was in your bag is gone"}
            </p>
            <p className="mt-2 italic text-[var(--ink-soft)]">
              You will wake at home
            </p>
          </div>
        </div>
      )}
    </>
  );
}
