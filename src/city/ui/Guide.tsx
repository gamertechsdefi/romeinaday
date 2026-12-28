"use client";

import { type ReactNode, useEffect, useState } from "react";
import { inArena } from "../arena/place";
import { RING } from "../arena/ring";
import { goTo } from "../artifact/interact";
import { floorHint } from "../artifact/plan";
import { balloonNear } from "../balloon/state";
import { inBaths } from "../baths/plan";
import { inCircus } from "../circus/place";
import { FOES } from "../crime/brawl";
import { crimeNow, jailed, laidLow } from "../crime/state";
import { LANDMARK_BY_ID, LANDMARKS } from "../data/landmarks";
import { prayerAt, roomIn } from "../homes/plan";
import { homeNow, showHome } from "../homes/state";
import { objective } from "../life/objective";
import { placeAt } from "../life/places";
import { getLife, lifeActions, useLife } from "../life/store";
import { EMPEROR } from "../names";
import { playNow } from "../play/state";
import { HORSE } from "../ride/horse";
import { city, getCity, useCity } from "../state/store";
import { atStart, swims } from "../swim/place";
import { STROKE } from "../swim/stroke";
import { byTouch, useTouch } from "../walk/input";
import { PLAYER } from "../walk/player";
import { guide, type Tip, useGuide } from "../xeus/guide";
import { nextSight } from "./goal";
import Line from "./Line";
import { landmarkNear } from "./mapData";
import { card, chip } from "./styles";

const PORTRAIT = new URL("../xeus/portrait.webp", import.meta.url).href;

/** His face, in a gold ring. */
export function Portrait({ className = "" }: { className?: string }) {
  return (
    // biome-ignore lint/performance/noImgElement: a small picture, already the size it is shown at
    <img
      src={PORTRAIT}
      alt={EMPEROR}
      width={256}
      height={256}
      draggable={false}
      className={`${className} shrink-0 select-none rounded-full border-2 border-[#c8961e] shadow-[0_2px_8px_rgba(43,33,24,0.4)]`}
    />
  );
}

/** On the rim of the minimap: press his face to ask him something. */
export function AskXeus({ className = "" }: { className?: string }) {
  const open = useGuide((g) => g.open);
  return (
    <button
      type="button"
      title="Ask Xeus, your guide (Q)"
      aria-label={`Ask ${EMPEROR}, your guide`}
      aria-expanded={open}
      // Keep the focus off it, or the space bar would press it again.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => guide.ask(!open)}
      className={`${className} pointer-events-auto rounded-full transition-transform hover:scale-110 active:scale-95`}
    >
      <Portrait className="size-12 touch:size-11" />
    </button>
  );
}

/* -------------------------------------------------------- what he answers */

type Deed = { label: string; run: () => void };
type Answer = { text: string; deeds?: Deed[] };

/** Going anywhere is not on offer in a cell, or with the watch at your heels. */
const free = () => !jailed() && !laidLow() && crimeNow().stars === 0;
const go = (label: string, id: string): Deed[] =>
  free() ? [{ label, run: () => goTo(`landmark:${id}`) }] : [];

function toSee(): Answer {
  const { discovered } = getCity();
  const l = nextSight(discovered, PLAYER.x, PLAYER.z);
  if (!l)
    return {
      text: "You have found every sight of Rome. My senators can't say as much. Now enjoy my games.",
      deeds: go("Go to the Colosseum", "colosseum"),
    };
  return {
    text: `${l.english}. ${l.story[0]}`,
    deeds: [
      { label: "Mark the way", run: () => city.setWaypoint(l.id) },
      ...go("Take me there", l.id),
    ],
  };
}

function here(): Answer {
  if (!PLAYER.aloft && inBaths(PLAYER.x, PLAYER.z))
    return {
      text: "My baths. Cold water, then warm, then hot: stay a while in each. It rests you and heals you.",
    };
  const room = roomIn(PLAYER.x, PLAYER.z);
  if (room === "home") return home();
  if (room)
    return {
      text:
        room === "church"
          ? "A church, after Constantine's own. Find a place between the benches, and kneel."
          : "A mosque, three centuries early: Rome is open to everyone. Wash at the fountain, find a line on the carpet, and pray.",
    };
  if (PLAYER.aloft)
    return {
      text: `Rome, all of it! Hold ${byTouch() ? "UP to rise, DOWN" : "Space to rise, Shift"} to come down. The hills are named below you.`,
    };
  if (floorHint(PLAYER.x, PLAYER.z) !== undefined)
    return {
      text: "Artifact, my museum. Step up to a model and it takes you to the real place. Or walk out: the Colosseum is just below.",
    };
  const id = landmarkNear(PLAYER.x, PLAYER.z);
  const l = id ? LANDMARK_BY_ID.get(id) : null;
  if (!l)
    return {
      text: "Ordinary streets: this is where Rome lives. Follow the arrow to something grander.",
    };
  return {
    text: `${l.english}. ${l.story[0]}`,
    deeds: [{ label: "Tell me the rest", run: () => city.select(l.id) }],
  };
}

/** Any of the city's stops (life/travel.ts). */
const take = (label: string, id: string): Deed[] =>
  free() ? [{ label, run: () => goTo(id) }] : [];

const home = (): Answer => {
  const inside = roomIn(PLAYER.x, PLAYER.z) === "home";
  return {
    text: "The middle house on New Street, across from the great banner. Sweep it, eat there, sleep there. Furnish it well, and each day tires you less.",
    deeds: inside
      ? [{ label: "Furnish it", run: () => showHome(true) }]
      : take("Take me home", "home"),
  };
};
const flight = (): Answer => ({
  text: `Take my balloon, beside the museum. Hold ${byTouch() ? "UP to rise, DOWN" : "Space to rise, Shift"} to come down, and steer as you walk. Land anywhere dry.`,
  deeds: take("Take me to the balloon", "balloon"),
});
const worship = (): Answer => ({
  text: "On New Street: the church at one end, the mosque at the other. Both are open all day.",
  deeds: [
    ...take("To the church", "church"),
    ...take("To the mosque", "mosque"),
  ],
});

const markets = (): Answer => ({
  text: "Buy where it's cheap: wine, oil and glass at the Emporium, cloth and tools in the Subura, food by the Circus. Sell it across the city for more. Then buy a share in a stall, and earn every night.",
  deeds: [
    ...take("New Street", "market:street"),
    ...take("The Emporium", "market:emporium"),
    ...take("The Subura", "market:subura"),
    ...take("By the Circus", "market:circus"),
  ],
});

function living(): Answer {
  const { life, living: on, status } = getLife();
  if (life && on) {
    const now = objective(life, getCity().hour, PLAYER.x, PLAYER.z);
    // Without the key the card names.
    const next = now.text.replace(/ \([FT]\)$/, "");
    return {
      text: `Your next step: ${next.charAt(0).toLowerCase()}${next.slice(1)}. Carry sacks, deliver bread, or trade between markets. Keep your savings in the strongbox at home, where no thief can reach.`,
    };
  }
  if (status === "online")
    return {
      text: "You are my guest: look at everything. To work, earn and rise, start a life.",
      deeds: [
        {
          label: life ? "Continue my life" : "Start a life",
          run: () => lifeActions.join(),
        },
      ],
    };
  return {
    text: "You are my guest: look at everything. You can't start a life just now, because the city's records are closed.",
  };
}

function games(): Answer {
  return {
    text: "All day, and free: fighters in the Colosseum, chariots in the Circus Maximus. I decide who is spared, and I drop the cloth that starts the race.",
    deeds: [...go("Colosseum", "colosseum"), ...go("Circus Maximus", "circus")],
  };
}

function law(): Answer {
  if (crimeNow().stars > 0)
    return {
      text: "My watch is after you! Get out of sight, and hide in a doorway or a stall. They forget in time, unless you strike them.",
    };
  return {
    text: "Steal, rob or kill, and the watch hunts you. One or two stars: the cells. Three: a beating. Four: death. Stay out of sight and the stars fade.",
  };
}

function horses(): Answer {
  return {
    text: HORSE.has
      ? byTouch()
        ? "You have one. The horse button calls it, mounts it and gets you down."
        : "You have one. H calls it, mounts it and gets you down."
      : "Ask at a stable: they are on your map. Horses tied at a rail are someone's, and taking one brings the watch.",
    deeds: [{ label: "Open the map", run: () => city.openMap(true) }],
  };
}

const swimming = (): Answer => ({
  text: `In my river: just walk in. ${byTouch() ? "FAST" : "Shift"} is a quicker stroke, but it costs breath. My race crosses the Tiber and back, and the first three win silver.`,
  deeds: free()
    ? [{ label: "Take me to the race", run: () => goTo("swimming") }]
    : [],
});

const playing = (): Answer => ({
  text: "Drive four horses in the Circus. Train at the school, then fight in the Colosseum. Or throw dice, fish, row, and soak in my baths.",
  deeds: [
    ...go("Chariots", "circus"),
    ...take("Gladiators' school", "school"),
    ...take("Dice", "tavern:emporium"),
    ...go("Baths", "caracalla"),
    ...take("Fishing", "fishing:0"),
    ...take("Boats", "boats:campus"),
  ],
});

const who = (): Answer => ({
  text: `${EMPEROR}. Constantine keeps the frontier, Licinius holds the East, and Rome is mine: her streets, her games and her guests. The hat I brought with me.`,
});

const TOPICS: { ask: string; answer: () => Answer }[] = [
  { ask: "Next sight", answer: toSee },
  { ask: "This place", answer: here },
  { ask: "My home", answer: home },
  { ask: "Balloon", answer: flight },
  { ask: "Prayer", answer: worship },
  { ask: "Activities", answer: playing },
  { ask: "The games", answer: games },
  { ask: "Swimming", answer: swimming },
  { ask: "Earning", answer: living },
  { ask: "Markets", answer: markets },
  { ask: "Horses", answer: horses },
  { ask: "The law", answer: law },
  { ask: "About you", answer: who },
];

function Audience() {
  const [said, setSaid] = useState<Answer>(() => ({
    text:
      crimeNow().stars > 0 ? law().text : "Ave! What would you like to know?",
  }));
  const [asked, setAsked] = useState<string | null>(null);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center px-3 short:bottom-2 max-sm:bottom-3">
      <section
        aria-label={`${EMPEROR}, your guide`}
        className={`${card} pointer-events-auto relative flex max-h-[70dvh] w-full max-w-2xl flex-col rounded-xl border-[#c8961e]/70 p-4 short:max-h-[calc(100dvh-1rem)] short:p-3`}
      >
        <div className="flex min-h-0 gap-4 overflow-y-auto max-sm:gap-3">
          <Portrait className="size-24 short:size-14 max-sm:size-16" />
          {/* Tall enough for most answers, so the topics keep their place. */}
          <div className="min-h-28 min-w-0 flex-1 short:min-h-20 max-sm:min-h-28">
            <h2 className="pr-8 font-[family-name:var(--display)] text-sm tracking-[0.14em] text-[var(--ink)]">
              {EMPEROR.toUpperCase()}
              <span className="ml-2 text-[0.62rem] font-medium text-[#8a6712] max-sm:ml-0 max-sm:block">
                EMPEROR AND GUIDE
              </span>
            </h2>
            <p
              aria-live="polite"
              className="mt-1.5 text-sm leading-relaxed text-[var(--ink)] short:text-xs"
            >
              {said.text}
            </p>
            {!!said.deeds?.length && (
              <div className="mt-2 flex flex-wrap gap-2">
                {said.deeds.map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => {
                      guide.ask(false);
                      d.run();
                    }}
                    className="rounded bg-[var(--terracotta)] px-3 py-1.5 text-xs font-semibold text-[var(--parchment)] hover:opacity-90 touch:min-h-9"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="mt-3 grid shrink-0 grid-cols-3 gap-1.5 border-t border-[var(--line)]/60 pt-3 sm:grid-cols-5 short:mt-2 short:grid-cols-7 short:pt-2">
          {TOPICS.map((t) => (
            <button
              key={t.ask}
              type="button"
              aria-pressed={asked === t.ask}
              className={`${chip} touch:px-1 ${asked === t.ask ? "border-[var(--terracotta)] font-semibold text-[var(--terracotta)]" : ""}`}
              onClick={() => {
                setSaid(t.answer());
                setAsked(t.ask);
              }}
            >
              {t.ask}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => guide.ask(false)}
          aria-label="Close"
          title="Close (Esc)"
          className="absolute right-2 top-1 rounded px-2.5 py-1.5 text-xl leading-none text-[var(--ink-soft)] hover:text-[var(--terracotta)] touch:size-11"
        >
          ×
        </button>
      </section>
    </div>
  );
}

/* ------------------------------------------------- what he says unasked */

/** The first of these that is so, and has not been said before. */
const TIPS: (Tip & {
  /** The same for thumbs, where the keys are named. */
  thumbs?: string;
  when: () => boolean;
})[] = [
  {
    id: "wanted",
    text: "You were seen! Get out of sight and hide until the stars fade.",
    when: () => crimeNow().stars > 0,
  },
  {
    id: "welcome",
    text: "Ave! Welcome to my city. Press Q to ask me anything.",
    thumbs: "Ave! Welcome to my city. Tap my face to ask me anything.",
    when: () => crimeNow().stars === 0,
  },
  {
    id: "home",
    text: "Your own house! Stand in the dust and press E to sweep. R furnishes it.",
    thumbs:
      "Your own house! Stand in the dust and press SWEEP. HOME furnishes it.",
    when: () => roomIn(PLAYER.x, PLAYER.z) === "home" && homeNow().dust > 0,
  },
  {
    id: "market",
    text: "A market! Prices differ in each. Buy cheap here, sell dear there: the map lists today's best trades.",
    when: () =>
      crimeNow().stars === 0 && placeAt(PLAYER.x, PLAYER.z)?.kind === "stall",
  },
  {
    id: "balloon",
    text: "Climb in! Hold Space to rise over Rome.",
    thumbs: "Climb in! Hold UP to rise over Rome.",
    when: () => balloonNear(),
  },
  {
    id: "aloft",
    text: "Space to rise, Shift to come down. Steer as you walk, and scroll to zoom.",
    thumbs:
      "UP to rise, DOWN to come down. Steer as you walk, and pinch to zoom.",
    when: () => PLAYER.aloft > 0,
  },
  {
    id: "worship",
    text: "Peace to this house. Press E to pray.",
    thumbs: "Peace to this house. Press PRAY.",
    when: () => prayerAt(PLAYER.x, PLAYER.z) !== null,
  },
  {
    id: "drive",
    text: "Whip them on the straights, hold them in before the bends. The inside is shortest.",
    when: () => playNow().mode === "drive",
  },
  {
    id: "fight",
    text: "Space is your shield. X strikes, held for a heavy blow. C kicks his shield aside, Z dodges.",
    thumbs:
      "SHIELD stops his blows. STRIKE, held for a heavy one. KICK his shield aside, and DODGE clear.",
    when: () => playNow().mode === "fight",
  },
  {
    id: "snatch",
    text: "In a hurry? J takes a rider's horse, or an ox cart. My watch won't like it.",
    thumbs:
      "In a hurry? SNATCH takes a rider's horse, or an ox cart. My watch won't like it.",
    when: () => crimeNow().snatch !== null,
  },
  {
    id: "brawl",
    text: "A fight! X strikes, held for heavy. C breaks a guard. V just as he swings stuns him. Z dodges.",
    thumbs:
      "A fight! PUNCH, held for heavy. KICK breaks a guard. BLOCK just as they swing stuns them.",
    when: () => playNow().mode === null && FOES.size > 0,
  },
  {
    id: "school",
    text: "Beat the trainer once, and you may fight in the Colosseum.",
    when: () => !PLAYER.aloft && RING.school.on(PLAYER.x, PLAYER.z),
  },
  {
    id: "baths",
    text: "Cold, warm, then hot. A while in each, and you walk out like new.",
    when: () => inBaths(PLAYER.x, PLAYER.z) !== null,
  },
  {
    id: "boat",
    text: "Mind the barges. Step out at any landing or low bank.",
    when: () => playNow().afloat,
  },
  {
    id: "fishing",
    text: "Patience. When the float dips, pull. The fishmonger on the Emporium quay buys fish.",
    when: () => playNow().mode === "line",
  },
  {
    id: "colosseum",
    text: "Take a seat: my box is straight across. Or watch from close by, down on the sand.",
    when: () => !PLAYER.aloft && inArena(PLAYER.x, PLAYER.z),
  },
  {
    id: "circus",
    text: "Take a seat by my box. When I drop the cloth, they run.",
    when: () => !PLAYER.aloft && inCircus(PLAYER.x, PLAYER.z),
  },
  {
    id: "breath",
    text: "Ease off! Swim slower and your breath comes back.",
    when: () => STROKE.spent,
  },
  {
    id: "race",
    text: "Race to the red floats and back. First home wins 12 denarii.",
    when: () => !PLAYER.aloft && atStart(PLAYER.x, PLAYER.z),
  },
  {
    id: "swim",
    text: "You swim like a Roman. Climb out where the bank is low.",
    when: () => swims(PLAYER.y),
  },
  {
    id: "streets",
    text: "Follow the arrow, top left, to the nearest new sight.",
    thumbs: "Follow the arrow under the map to the nearest new sight.",
    when: () =>
      !getLife().living &&
      !PLAYER.aloft &&
      !inArena(PLAYER.x, PLAYER.z) &&
      !inCircus(PLAYER.x, PLAYER.z) &&
      getCity().discovered.length < LANDMARKS.length &&
      floorHint(PLAYER.x, PLAYER.z) === undefined,
  },
];
/** How long a word of advice stays up, and the least time between two. */
const SHOWN_MS = 9_000;
const EVERY_MS = 25_000;

function Remark({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute right-3 top-[12rem] z-10 w-[19rem] max-w-[calc(100vw-1.5rem)] sm:right-6 sm:top-[17rem]">
      <div
        aria-live="polite"
        className={`${card} pointer-events-auto flex animate-[discover_0.6s_ease-out] items-start gap-3 rounded-lg border-[#c8961e]/70 p-3 short:gap-2 short:p-2`}
      >
        <Portrait className="size-14 short:size-9" />
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--ink)] short:text-[0.7rem] short:leading-snug">
          <span className="block font-[family-name:var(--display)] text-[0.62rem] tracking-[0.16em] text-[#8a6712]">
            {EMPEROR.toUpperCase()}
          </span>
          {children}
        </p>
        <button
          type="button"
          onClick={() => guide.hush()}
          aria-label="Dismiss"
          className="-mr-1.5 -mt-1.5 rounded px-2 py-1 text-lg leading-none text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
        >
          ×
        </button>
      </div>
    </div>
  );
}

/**
 * Xeus The Great, the player's guide: he answers when asked (Q, his face by
 * the map, or walking up to him in the museum), and now and then offers a
 * word of his own, each only once.
 */
export default function Guide() {
  const ready = useCity(
    (s) => s.walking && s.walkReady && !s.landing && !s.mapOpen,
  );
  const busy = useCity((s) => s.selected !== null || s.economyOpen);
  const asleep = useLife((s) => s.asleep);
  const open = useGuide((g) => g.open);
  const tip = useGuide((g) => g.tip);
  const touch = useTouch();

  useEffect(() => {
    if (!ready) return;
    let last = -EVERY_MS;
    const t = window.setInterval(() => {
      const now = performance.now();
      const { open: talking, tip: up } = guide.get();
      // Driving or fighting, only what helps with that.
      const { mode } = playNow();
      const own = mode === "drive" || mode === "fight";
      const past = up?.id === "drive" || up?.id === "fight";
      if (up && (own || past) && up.id !== mode) guide.hush();
      if (talking || up || jailed() || laidLow()) return;
      const next = TIPS.find(
        (x) => !guide.hasSaid(x.id) && (!own || x.id === mode) && x.when(),
      );
      const pressing = own || next?.id === "wanted" || next?.id === "brawl";
      if (!next || (now - last < EVERY_MS && !pressing)) return;
      last = now;
      guide.say({
        id: next.id,
        text: (byTouch() && next.thumbs) || next.text,
      });
    }, 700);
    return () => window.clearInterval(t);
  }, [ready]);

  useEffect(() => {
    // By touch its line keeps the time, once it is its turn (Line.tsx).
    if (!tip || touch) return;
    const t = window.setTimeout(() => guide.hush(), SHOWN_MS);
    return () => window.clearTimeout(t);
  }, [tip, touch]);

  if (!ready || asleep) return null;
  if (open) return <Audience />;
  if (touch)
    return tip ? (
      <Line key={tip.id} rank="tip" ms={6000} long onDone={() => guide.hush()}>
        <Portrait className="float-left mr-2 size-8" />
        {tip.text}
      </Line>
    ) : null;
  return tip && !busy ? <Remark>{tip.text}</Remark> : null;
}
