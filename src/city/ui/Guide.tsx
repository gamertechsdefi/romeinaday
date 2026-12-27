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
import { getLife, useLife } from "../life/store";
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
      alt="Xeus Augustus"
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
      aria-label="Ask Xeus Augustus, your guide"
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
      text: "You have found every sight of Rome. I have senators who could not say as much. Now go and enjoy my games.",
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
      text: "My baths. Begin in the cold water, go on to the warm and finish in the hot, and stay in each for a while: it rests you and mends you, and after all three you will feel like new.",
    };
  const room = roomIn(PLAYER.x, PLAYER.z);
  if (room === "home") return home();
  if (room)
    return {
      text:
        room === "church"
          ? "A church, after Constantine's own: the altar at the end, light from above. Find a place between the benches, and kneel."
          : "A mosque, which my city would wait three hundred years and more for. Rome is open to everyone now. Wash at the fountain, find a line on the carpet, and pray toward Mecca with the others.",
    };
  if (PLAYER.aloft)
    return {
      text: "Rome, all of it, and me not in the picture! Hold Space to rise and Shift to come down; on a phone, UP and DOWN. The names of the hills are written below you.",
    };
  if (floorHint(PLAYER.x, PLAYER.z) !== undefined)
    return {
      text: "This is Artifact, my museum. Each model on a plinth is a real place in the city: step up to one and it will take you there. Or walk out through the portico and start with the Colosseum, just below.",
    };
  const id = landmarkNear(PLAYER.x, PLAYER.z);
  const l = id ? LANDMARK_BY_ID.get(id) : null;
  if (!l)
    return {
      text: "Ordinary streets, and the better for it: this is where Rome lives. Watch the arrow under your list of sights, and it will lead you to something grander.",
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
    text: "Your home is on New Street, the middle house, across from the great banner. Sweep it, eat at your table, sleep in your own bed. Buy lamps, a brazier, a proper couch; and when you have the silver, have the walls painted and the floor laid in mosaic. The better the room, the less a day wears you out.",
    deeds: inside
      ? [{ label: "Furnish it", run: () => showHome(true) }]
      : take("Take me home", "home"),
  };
};
const flight = (): Answer => ({
  text: `Beside the museum, tied to its stage. It is fourteen centuries early, but I like the view. Climb in and hold ${byTouch() ? "UP to rise, DOWN" : "Space to rise, Shift"} to come down, and steer as you walk. Set it down gently anywhere dry, or let it take you back.`,
  deeds: take("Take me to the balloon", "balloon"),
});
const worship = (): Answer => ({
  text: "On New Street, both of them: the church at one end, the mosque at the other, each open all day to anyone who comes in peace.",
  deeds: [
    ...take("To the church", "church"),
    ...take("To the mosque", "mosque"),
  ],
});

function living(): Answer {
  const { life, living: on, status } = getLife();
  if (life && on) {
    const now = objective(life, getCity().hour, PLAYER.x, PLAYER.z);
    return {
      text: `Just now: ${now.text.charAt(0).toLowerCase()}${now.text.slice(1)}. Porters carry sacks at the Emporium, and the baker pays for deliveries. Eat, sleep at home, and keep what you save in the strongbox there, where no thief can reach it.`,
    };
  }
  if (status === "online")
    return {
      text: "You are my guest, free to look at everything. To work for your denarii and be somebody, begin a life in the city.",
      deeds: [{ label: "Begin a life", run: () => city.showLanding(true) }],
    };
  return {
    text: "You are my guest, free to look at everything. The city's record office is closed at the moment, so you can't begin a life of your own just now.",
  };
}

function games(): Answer {
  return {
    text: "They never stop: fighters in the Colosseum, chariots in the Circus Maximus, and it costs you nothing. In the Colosseum I sit straight across from you, and the beaten man's fate is mine to give. At the Circus the race starts when I drop the cloth.",
    deeds: [...go("Colosseum", "colosseum"), ...go("Circus Maximus", "circus")],
  };
}

function law(): Answer {
  if (crimeNow().stars > 0)
    return {
      text: "My watch is after you! Get out of their sight and stay out of it: a doorway or a stall will hide you when nobody is looking. They forget, in time. If you strike them, they won't.",
    };
  return {
    text: "Steal, rob or kill, and the watch comes for you: one star for a theft, more with every killing. One or two stars means the cells. At four, they will not stop at that. Stay out of sight and the stars fade.",
  };
}

function horses(): Answer {
  return {
    text: HORSE.has
      ? byTouch()
        ? "You have one. The button with the horse on it calls it, mounts, and gets you down."
        : "You have one. Press H to call it, to mount and to get down."
      : "Ask at a stable: they are marked on your map. Horses tied at a rail belong to somebody, and taking one will bring the watch.",
    deeds: [{ label: "Open the map", run: () => city.openMap(true) }],
  };
}

const swimming = (): Answer => ({
  text: `In my river, whenever you like: walk in until it carries you. ${byTouch() ? "Press FAST" : "Hold Shift"} for the quick stroke, but it costs breath, and whoever spends it all goes home last. My race is over the Tiber and back from the Campus Martius. The first three win silver.`,
  deeds: free()
    ? [{ label: "Take me to the race", run: () => goTo("swimming") }]
    : [],
});

const playing = (): Answer => ({
  text: "Whatever you have the nerve for. Drive four horses in the Circus. Train at the gladiators' school, then fight in the Colosseum. Throw dice in a tavern, fish from the quay, take a skiff out on the river, or soak in my baths until you are new again.",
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
  text: "Xeus Augustus. Constantine keeps the frontier and Licinius holds the East. Rome herself is mine: her streets, her games and her guests. The hat I brought with me.",
});

const TOPICS: { ask: string; answer: () => Answer }[] = [
  { ask: "What should I see?", answer: toSee },
  { ask: "What is this place?", answer: here },
  { ask: "What about my home?", answer: home },
  { ask: "Can I see Rome from above?", answer: flight },
  { ask: "Where can I pray?", answer: worship },
  { ask: "What can I play at?", answer: playing },
  { ask: "When are the games?", answer: games },
  { ask: "Where can I swim?", answer: swimming },
  { ask: "How do I make a living?", answer: living },
  { ask: "Where can I get a horse?", answer: horses },
  { ask: "What about the law?", answer: law },
  { ask: "Who are you?", answer: who },
];

function Audience() {
  const [said, setSaid] = useState<Answer>(() => ({
    text:
      crimeNow().stars > 0
        ? law().text
        : "Ave! What would you like to know about my city?",
  }));
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center px-3 short:bottom-2 max-sm:bottom-3">
      <section
        aria-label="Xeus Augustus, your guide"
        className={`${card} pointer-events-auto relative flex max-h-[70dvh] w-full max-w-2xl gap-4 overflow-y-auto rounded-xl border-[#c8961e]/70 p-4 short:max-h-[calc(100dvh-1rem)] short:p-3 max-sm:gap-3`}
      >
        <Portrait className="size-28 short:size-16 max-sm:size-16" />
        <div className="min-w-0 flex-1">
          <p className="pr-8 font-[family-name:var(--display)] text-sm tracking-[0.14em] text-[var(--ink)]">
            XEUS AUGUSTUS
            <span className="ml-2 text-[0.62rem] text-[#8a6712] max-sm:ml-0 max-sm:block">
              EMPEROR, AND YOUR GUIDE
            </span>
          </p>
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
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--line)]/60 pt-3 short:mt-2 short:pt-2">
            {TOPICS.map((t) => (
              <button
                key={t.ask}
                type="button"
                className={chip}
                onClick={() => setSaid(t.answer())}
              >
                {t.ask}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => guide.ask(false)}
          aria-label="Close"
          title="Close (Esc)"
          className="absolute right-2 top-1 rounded px-2.5 py-1.5 text-xl leading-none text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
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
    text: "That was seen! Get out of my watchmen's sight and stay hidden until the stars fade.",
    when: () => crimeNow().stars > 0,
  },
  {
    id: "welcome",
    text: "Ave! Rome is mine to show you. Come and speak with me, or press my face by the map.",
    thumbs:
      "Ave! Rome is mine to show you. Press my face by the map to ask me anything.",
    when: () => crimeNow().stars === 0,
  },
  {
    id: "home",
    text: "Your own house! It wants sweeping: stand in the dust and press E. Your table and your bed are here, and R buys what is missing.",
    thumbs:
      "Your own house! Stand in the dust and press SWEEP. Your table and your bed are here, and HOME buys what is missing.",
    when: () => roomIn(PLAYER.x, PLAYER.z) === "home" && homeNow().dust > 0,
  },
  {
    id: "balloon",
    text: "Climb in! It rises while you hold Space, and all of Rome will be under you.",
    thumbs:
      "Climb in! It rises while you hold UP, and all of Rome will be under you.",
    when: () => balloonNear(),
  },
  {
    id: "aloft",
    text: "Hold Space, or UP, to rise; Shift, or DOWN, to come down. Steer as you walk, and scroll to stand nearer or farther off.",
    thumbs:
      "Hold UP to rise and DOWN to come down. Steer as you walk, and pinch to stand nearer or farther off.",
    when: () => PLAYER.aloft > 0,
  },
  {
    id: "worship",
    text: "Peace to this house. Come in as far as you like, and press E to pray.",
    thumbs: "Peace to this house. Come in as far as you like, and press PRAY.",
    when: () => prayerAt(PLAYER.x, PLAYER.z) !== null,
  },
  {
    id: "drive",
    text: "The inside is the short way round, but not at full gallop. Whip them on the straights, and hold them in before each bend.",
    when: () => playNow().mode === "drive",
  },
  {
    id: "fight",
    text: "Fight him your own way. Space is your shield, X a quick cut, X held a heavy one. If he hides behind his shield, C kicks it aside; Z takes you out of reach.",
    thumbs:
      "Fight him your own way. SHIELD stops his blows, STRIKE is a quick cut, and held it is a heavy one. If he hides behind his shield, KICK it aside; DODGE takes you out of reach.",
    when: () => playNow().mode === "fight",
  },
  {
    id: "snatch",
    text: "In a hurry? J pulls a rider down and puts you on the horse. It does for an ox cart too. My watchmen will want a word.",
    thumbs:
      "In a hurry? SNATCH pulls a rider down and puts you on the horse. It does for an ox cart too. My watchmen will want a word.",
    when: () => crimeNow().snatch !== null,
  },
  {
    id: "brawl",
    text: "A fight! X is quick, X held is heavy, C kicks a man out of his guard. Raise V just as he swings and he reels; Z takes you clear.",
    thumbs:
      "A fight! Tap PUNCH, or hold it for a heavy blow; KICK breaks a guard. BLOCK just as they swing and they reel; DODGE takes you clear.",
    when: () => playNow().mode === null && FOES.size > 0,
  },
  {
    id: "school",
    text: "My gladiators train here. Beat the trainer once, and the Colosseum's sand is open to you.",
    when: () => !PLAYER.aloft && RING.school.on(PLAYER.x, PLAYER.z),
  },
  {
    id: "baths",
    text: "Cold, then warm, then hot. A while in each water, and you walk out like new.",
    when: () => inBaths(PLAYER.x, PLAYER.z) !== null,
  },
  {
    id: "boat",
    text: "Mind the barges. You can step out wherever there is a landing or a low bank.",
    when: () => playNow().afloat,
  },
  {
    id: "fishing",
    text: "Patience. When the float goes under, pull. The fishmonger on the Emporium quay pays for what you bring him.",
    when: () => playNow().mode === "line",
  },
  {
    id: "colosseum",
    text: "Take a seat: my box is straight across. “Watch from close by” takes you down to the sand.",
    when: () => !PLAYER.aloft && inArena(PLAYER.x, PLAYER.z),
  },
  {
    id: "circus",
    text: "Find a seat by my box at the finish. When I let the cloth fall, they run.",
    when: () => !PLAYER.aloft && inCircus(PLAYER.x, PLAYER.z),
  },
  {
    id: "breath",
    text: "Your arms are heavy! Ease off before your breath runs out, and it comes back while you swim.",
    when: () => STROKE.spent,
  },
  {
    id: "race",
    text: "They race here, over to the red floats and back. When the cloth drops, swim! First home wins 12 denarii.",
    when: () => !PLAYER.aloft && atStart(PLAYER.x, PLAYER.z),
  },
  {
    id: "swim",
    text: "You swim like a Roman. Come out wherever the bank is low.",
    when: () => swims(PLAYER.y),
  },
  {
    id: "streets",
    text: "Follow the arrow, top left, to the nearest sight you haven't found yet.",
    thumbs:
      "Follow the arrow under the map to the nearest sight you haven't found yet.",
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
const SHOWN_MS = 13_000;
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
            XEUS AUGUSTUS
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
 * Xeus Augustus, the player's guide: he answers when asked (Q, his face by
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
