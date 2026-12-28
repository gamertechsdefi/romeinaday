"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { openPanel, useCrime } from "../crime/state";
import { lifeActions, useLife } from "../life/store";
import { GAME } from "../names";
import { city, useCity } from "../state/store";
import { useSwim } from "../swim/state";
import { STROKE } from "../swim/stroke";
import { buzz } from "../walk/input";
import { openChat } from "./Chat";
import Sheet from "./Sheet";
import Sign, { type SignId } from "./Signs";
import { chip } from "./styles";
import TimeControl from "./TimeControl";
import { Star } from "./WantedHud";

/** Food and rest are only shown from here down, of 100. */
const WANTING = 40;

const shade = "bg-[rgba(38,28,20,0.72)] text-[var(--card)]";

/** A slim bar with its sign, and nothing else. */
function Bar({
  sign,
  label,
  value,
  colour,
  small = false,
}: {
  sign: ReactNode;
  label: string;
  value: number;
  colour: string;
  small?: boolean;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="img"
      aria-label={`${label}: ${v} of 100`}
      className={`flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 ${shade} ${small ? "w-28" : "w-40 max-[379px]:w-32 short:w-36"}`}
    >
      <span className="flex size-4 shrink-0 items-center justify-center">
        {sign}
      </span>
      <span
        className={`flex-1 overflow-hidden rounded-full bg-[var(--card)]/25 ${small ? "h-1.5" : "h-2.5"}`}
      >
        <span
          className={`block h-full rounded-full transition-[width] duration-500 ${v < 25 ? "animate-[vital-low_1.1s_ease-in-out_infinite]" : ""}`}
          style={{ width: `${v}%`, background: colour }}
        />
      </span>
    </div>
  );
}

const Heart = () => (
  <svg viewBox="0 0 20 20" className="size-4 text-[#e8695a]" aria-hidden="true">
    <path
      d="M10 16.5C4.8 12.7 3 10.3 3 7.7 3 5.6 4.6 4 6.6 4c1.4 0 2.7.8 3.4 2 .7-1.2 2-2 3.4-2C15.4 4 17 5.6 17 7.7c0 2.6-1.8 5-7 8.8Z"
      fill="currentColor"
    />
  </svg>
);

/** In the water: the breath left. */
function Breath() {
  const [left, setLeft] = useState(1);
  useEffect(() => {
    const t = window.setInterval(
      () => setLeft(Math.round(STROKE.breath * 25) / 25),
      150,
    );
    return () => window.clearInterval(t);
  }, []);
  return (
    <Bar
      small
      sign={<Sign id="drop" className="size-4 text-[#8fd0dc]" />}
      label="Breath"
      value={left * 100}
      colour={left < 0.25 ? "#e0694f" : "#5fb2c2"}
    />
  );
}

/** The purse, small; what comes in or goes out shows beside it for a moment. */
function Coins({ denarii }: { denarii: number }) {
  const was = useRef(denarii);
  const [change, setChange] = useState<{ by: number; n: number } | null>(null);
  useEffect(() => {
    const by = denarii - was.current;
    was.current = denarii;
    if (by) setChange((c) => ({ by, n: (c?.n ?? 0) + 1 }));
  }, [denarii]);
  return (
    <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
      <span
        role="img"
        aria-label={`${denarii} denarii in your purse`}
        className={`flex items-center gap-1 rounded-full py-0.5 pl-1 pr-2 ${shade}`}
      >
        <span
          aria-hidden="true"
          className="flex size-4 items-center justify-center rounded-full bg-gradient-to-br from-[#e6bf55] to-[#a07a1c] text-[0.6rem] font-bold text-[#fff6dc]"
        >
          d
        </span>
        {denarii}
      </span>
      {change && (
        <span
          key={change.n}
          aria-hidden="true"
          className={`animate-[coin-change_2.2s_ease-out_forwards] [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] ${change.by > 0 ? "text-[#c9e58a]" : "text-[#ffab98]"}`}
        >
          {change.by > 0 ? "+" : ""}
          {change.by}
        </span>
      )}
    </div>
  );
}

function Vitals() {
  const life = useLife((s) => (s.living ? s.life : null));
  const visitor = useCrime((s) => s.purse);
  const health = useCrime((s) => s.health);
  const stars = useCrime((s) => s.stars);
  const seen = useCrime((s) => s.seen);
  const wet = useSwim((s) => s.wet);

  // A blow is felt.
  const was = useRef(health);
  useEffect(() => {
    if (health < was.current - 1) buzz(35);
    was.current = health;
  }, [health]);

  return (
    <section
      aria-label="Health and purse"
      className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5 short:top-2.5"
    >
      <Bar
        sign={<Heart />}
        label="Health"
        value={health}
        colour={health >= 60 ? "#8fae55" : health >= 30 ? "#e0a21f" : "#e0694f"}
      />
      <div className="flex items-center gap-1.5">
        <Coins
          // Another purse altogether is no gain or loss.
          key={life ? "life" : "visit"}
          denarii={life ? life.denarii : visitor}
        />
        {stars > 0 && (
          <div
            role="img"
            aria-label={`Wanted: ${stars} of 5 stars`}
            className={`flex rounded-full px-1.5 py-0.5 ${shade}`}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} on={n <= stars} seen={seen} className="size-4" />
            ))}
          </div>
        )}
      </div>
      {life && life.hunger < WANTING && (
        <Bar
          small
          sign={<Sign id="loaf" className="size-4 text-[#f0c55a]" />}
          label="Fed"
          value={life.hunger}
          colour={life.hunger < 25 ? "#e0694f" : "#e0a21f"}
        />
      )}
      {life && life.energy < WANTING && (
        <Bar
          small
          sign={<Sign id="moon" className="size-4 text-[#cfd6ee]" />}
          label="Rested"
          value={life.energy}
          colour={life.energy < 25 ? "#e0694f" : "#e0a21f"}
        />
      )}
      {wet && <Breath />}
    </section>
  );
}

/** All that is not needed every moment, behind one button. */
function Menu() {
  const [open, setOpen] = useState(false);
  const mapOpen = useCity((s) => s.mapOpen);
  const living = useLife((s) => s.living && !!s.life);
  const guest = useLife((s) => s.username === null);
  const online = useLife((s) => s.status === "online");
  const here = useLife((s) => s.instance?.players);
  const name = useLife((s) => s.life?.character.name);
  if (mapOpen) return null;
  const item = (
    sign: SignId,
    label: string,
    run: () => void,
    more?: string,
    off = false,
  ) => (
    <button
      key={label}
      type="button"
      disabled={off}
      onClick={() => {
        setOpen(false);
        run();
      }}
      className="flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--parchment)] text-xs font-semibold active:scale-95"
    >
      <Sign id={sign} className="size-6 text-[var(--terracotta)]" />
      <span>
        {label}
        {more && (
          <span className="font-normal text-[var(--ink-soft)]"> {more}</span>
        )}
      </span>
    </button>
  );
  return (
    <>
      <button
        type="button"
        aria-label="Menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`pointer-events-auto absolute right-[8.25rem] top-3 flex size-11 items-center justify-center rounded-full border border-[var(--card)]/40 active:scale-95 short:top-2.5 ${shade}`}
      >
        <Sign id="menu" className="size-5" />
      </button>
      {open && (
        <Sheet titleId="menu-title" onClose={() => setOpen(false)}>
          <div className="flex items-center justify-between gap-2">
            <h2 id="menu-title" className="truncate tracking-[0.14em]">
              {living && name ? name.toUpperCase() : GAME.toUpperCase()}
            </h2>
            <button
              type="button"
              className={chip}
              onClick={() => setOpen(false)}
            >
              Close
            </button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {item("bag", "Bag", () => openPanel("bag"))}
            {item("map", "Map", () => city.openMap(true))}
            {living &&
              item("out", "Travel", () => lifeActions.showTravel(true))}
            {living &&
              item(
                "talk",
                "Talk",
                openChat,
                online && here ? `· ${here}` : undefined,
                !online,
              )}
            {living &&
              guest &&
              item("box", "Save", () => lifeActions.showAccount("save"))}
            {!living &&
              online &&
              item("coin", name ? "Continue" : "Start a life", () =>
                lifeActions.join(),
              )}
            {!living &&
              item("home", "Front page", () => city.showLanding(true))}
            {living && item("door", "Leave", () => lifeActions.leave())}
          </div>
          <div className="mt-3">
            <TimeControl menu />
          </div>
        </Sheet>
      )}
    </>
  );
}

/** What a phone shows at the top: health by itself, the coins, the menu. */
export default function PhoneHud() {
  return (
    <>
      <Vitals />
      <Menu />
    </>
  );
}
