"use client";

import {
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { HANDS } from "../crime/moves";
import { CRIME, useCrime } from "../crime/state";
import { useHomePanel } from "../homes/state";
import { lifeActions, useLife } from "../life/store";
import { usePlay } from "../play/state";
import { type HorseState, useHorse } from "../ride/horse";
import { SNATCH } from "../ride/snatch";
import { useCity } from "../state/store";
import { useSwim } from "../swim/state";
import { buzz, INPUT, releasePad, setTouch } from "../walk/input";
import { useGuide } from "../xeus/guide";
import { deedOf } from "./deeds";
import { useArmed } from "./Hints";
import Sign, { type SignId } from "./Signs";

/** A thumb resting this near the middle of the pad (of its radius) stands still. */
const DEAD = 0.2;
/** How far the knob slides from the middle, as a share of the pad's radius. */
const REACH = 0.55;
/** A button that has just changed what it does takes no press for so long, ms:
 * the thumb was on its way to the old one. */
const CHANGED_MS = 280;
/** Somebody has to be in reach for so long before the buttons turn to them, and
 * gone for so long before they turn back, ms: not at everyone one runs past. */
const NEAR_MS = 250;
const GONE_MS = 900;
/** Offered all the time one is somewhere: never on the big button, where a
 * thumb that wants to jump would press it. */
const STANDING = new Set(["LEAVE", "RETURN", "HOME", "GET OFF"]);
/** Bread is offered on a button from here down, of 100. */
const HUNGRY = 45;
const HURT = 60;
/** The walker's words to someone in a seat, at a show or elsewhere. */
const SEATED = ["Move to stand up", "E · Leave the show"];

/**
 * Touch play is on from the start where a finger is the main pointer, and
 * from the first touch elsewhere; a walking key turns it off (see Walker).
 */
function useTouchMode() {
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) setTouch(true);
    const down = (e: globalThis.PointerEvent) => {
      if (e.pointerType === "touch") setTouch(true);
    };
    window.addEventListener("pointerdown", down, true);
    return () => window.removeEventListener("pointerdown", down, true);
  }, []);
}

/**
 * The stick: it stands where the thumb comes down, anywhere in the bottom
 * left of the screen, and goes back to its corner when let go.
 */
function Stick() {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const finger = useRef<number | null>(null);
  /** Its middle, and its radius, while a thumb is on it. */
  const at = useRef({ x: 0, y: 0, r: 1 });
  useEffect(() => releasePad, []);

  const steer = (e: PointerEvent) => {
    let x = (e.clientX - at.current.x) / at.current.r;
    let y = (e.clientY - at.current.y) / at.current.r;
    const far = Math.hypot(x, y);
    if (far > 1) {
      x /= far;
      y /= far;
    }
    const still = far < DEAD;
    INPUT.x = still ? 0 : x;
    INPUT.y = still ? 0 : -y;
    // The knob is as wide as the stick's radius times 0.8.
    if (knob.current)
      knob.current.style.transform = `translate(${((x * REACH) / 0.8) * 100}%, ${((y * REACH) / 0.8) * 100}%)`;
  };
  const release = (e: PointerEvent) => {
    if (e.pointerId !== finger.current) return;
    finger.current = null;
    releasePad();
    if (knob.current) knob.current.style.transform = "";
    if (base.current) {
      base.current.style.transform = "";
      base.current.style.opacity = "";
    }
  };

  return (
    <div
      role="application"
      aria-label="Walk: slide your thumb"
      className="pointer-events-auto absolute bottom-0 left-0 h-60 w-1/2 touch-none select-none [-webkit-touch-callout:none] short:h-52 short:w-2/5"
      onPointerDown={(e) => {
        const b = base.current;
        if (finger.current !== null || !b) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const zone = e.currentTarget.getBoundingClientRect();
        const r = b.getBoundingClientRect();
        const half = r.width / 2;
        // Under the thumb, but whole on the screen.
        const x = Math.max(e.clientX, zone.left + half);
        const y = Math.min(e.clientY, zone.bottom - half);
        at.current = { x, y, r: half };
        b.style.transform = `translate(${x - r.left - half}px, ${y - r.top - half}px)`;
        b.style.opacity = "1";
        steer(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === finger.current) steer(e);
      }}
      onLostPointerCapture={release}
    >
      <div
        ref={base}
        className="absolute bottom-5 left-5 size-32 max-[379px]:size-28 rounded-full border-2 border-[var(--card)]/60 bg-[rgba(43,33,24,0.35)] text-[var(--card)] opacity-65 short:bottom-4 short:size-28"
      >
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0"
          aria-hidden="true"
        >
          {[0, 90, 180, 270].map((a) => (
            <path
              key={a}
              d="M50 7 L56 15 L44 15 Z"
              transform={`rotate(${a} 50 50)`}
              fill="currentColor"
            />
          ))}
        </svg>
        <div
          ref={knob}
          className="absolute left-[30%] top-[30%] size-[40%] rounded-full bg-[var(--card)]/90 shadow-[0_2px_8px_rgba(43,33,24,0.45)]"
        />
      </div>
    </div>
  );
}

/** What a button does just now. */
type Does = {
  /** Told apart by this: a new one is a new thing to press. */
  id: string;
  word: string;
  sub?: string;
  sign: SignId;
  label: string;
  tone?: "plain" | "go" | "bad" | "blue";
  act?: () => void;
  /** Pressed for as long as the finger is down. */
  hold?: (on: boolean) => void;
  /** For one that stays on. */
  on?: boolean;
  /** Nothing to do it to. */
  idle?: boolean;
};

const TONES = {
  plain: "border-[var(--card)]/60 bg-[rgba(38,28,20,0.62)]",
  go: "border-[var(--card)] bg-[rgba(181,83,44,0.92)]",
  bad: "border-[var(--card)] bg-[rgba(142,47,37,0.92)]",
  blue: "border-[var(--card)] bg-[rgba(47,84,112,0.92)]",
};
/** The places, fanned about the right thumb: they never move. */
const PLACES = {
  big: "bottom-0 right-0 size-[4.75rem]",
  second: "bottom-0 right-[5.5rem] size-[3.75rem]",
  upper: "bottom-[5.5rem] right-0 size-[3.75rem]",
  upper2: "bottom-[4.5rem] right-[4.5rem] size-[3.75rem]",
  side: "bottom-0 right-[10rem] size-[3.25rem]",
  far: "bottom-[4.25rem] right-[9.1rem] size-[3.25rem]",
};

function Slot({
  place,
  does,
}: {
  place: keyof typeof PLACES;
  does: Does | null | undefined;
}) {
  const since = useRef(0);
  const id = does?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: timed from each change of what it does
  useEffect(() => {
    since.current = performance.now();
  }, [id]);
  const holding = does?.hold;
  // Taken away from under the finger: it is up.
  const held = useRef<Does["hold"]>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: let go at each change of what it does
  useEffect(
    () => () => {
      held.current?.(false);
      held.current = undefined;
    },
    [id],
  );
  if (!does) return null;
  const press = () => {
    if (does.idle || performance.now() - since.current < CHANGED_MS) return;
    buzz();
    does.act?.();
  };
  const small = place === "side" || place === "far";
  return (
    <button
      type="button"
      aria-label={does.label}
      aria-pressed={does.on}
      aria-disabled={does.idle}
      className={`pointer-events-auto absolute flex touch-none select-none flex-col items-center justify-center rounded-full border-2 text-[var(--card)] shadow-[0_2px_10px_rgba(20,14,8,0.35)] transition-transform active:scale-90 ${PLACES[place]} ${TONES[does.on ? "go" : (does.tone ?? "plain")]} ${does.idle ? "opacity-45" : ""}`}
      // At the touch, not on a click: with a thumb already on the stick, the
      // browser makes no clicks of what a second finger does.
      onPointerDown={(e) => {
        if (!holding) return press();
        // Nobody is struck by a thumb that was on its way to jump.
        if (does.id === "hit" && performance.now() - since.current < CHANGED_MS)
          return;
        e.currentTarget.setPointerCapture(e.pointerId);
        buzz();
        held.current = holding;
        holding(true);
      }}
      onLostPointerCapture={() => {
        held.current?.(false);
        held.current = undefined;
      }}
      // A click with no pointer is a screen reader's.
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        if (e.detail === 0 && !holding) press();
      }}
    >
      <Sign
        id={does.sign}
        className={
          place === "big" ? "size-7" : small ? "size-5" : "size-[1.4rem]"
        }
      />
      <span
        className={`font-bold leading-none tracking-[0.03em] ${place === "big" ? "text-[0.7rem]" : "text-[0.58rem]"}`}
      >
        {does.word}
      </span>
      {does.sub && (
        <span className="mt-0.5 max-w-[76%] truncate text-[0.56rem] leading-none opacity-90">
          {does.sub}
        </span>
      )}
    </button>
  );
}

const HORSE_DOES: Partial<Record<HorseState, string>> = {
  riding: "GET OFF",
  near: "RIDE",
  away: "CALL",
};

/** E or R, as whatever it would do here. */
function promptDoes(hint: string | null): Does | null {
  const d = deedOf(hint);
  if (!d) return null;
  return {
    id: d.text,
    word: d.word,
    sub: d.sub,
    sign: d.sign,
    label: d.text,
    tone: d.bad ? "bad" : d.key === "E" ? "go" : "plain",
    act: () => {
      if (d.key === "E") INPUT.use = true;
      else INPUT.alt = true;
    },
  };
}

/** `on`, once it has been so for a moment. */
function useSettled(on: boolean) {
  const [settled, setSettled] = useState(on);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(on), on ? NEAR_MS : GONE_MS);
    return () => window.clearTimeout(t);
  }, [on]);
  return settled;
}

/** What the big button may turn to. */
const chief = (d: Does | null) => (d && !STANDING.has(d.word) ? d : null);

type Pad = Partial<Record<keyof typeof PLACES, Does | null>>;

/**
 * Playing with thumbs: a stick on the left, and on the right a few buttons
 * that keep their places and change what they do, as in a football game: one
 * set for the street, one for people, and one for each thing to play at. They
 * turn by themselves: beside a horse, a shop or a seat the big one is what can
 * be done there, and beside a passer-by the set is for fighting and stealing.
 * Dragging anywhere else looks around, and a pinch zooms. Hidden by CSS
 * unless the page is played by touch.
 */
export default function TouchControls() {
  useTouchMode();
  const ready = useCity((s) => s.walking && s.walkReady && !s.landing);
  // An open panel has the bottom of the screen.
  const sheet = useCity(
    (s) => s.selected !== null || s.person !== null || s.economyOpen,
  );
  const hint = useCity((s) => s.walkHint);
  const alt = useCity((s) => s.walkAlt);
  const bread = useLife((s) => (s.living && s.life ? s.life.bread : 0));
  const hungry = useLife((s) => (s.life?.hunger ?? 100) < HUNGRY);
  const hurt = useCrime((s) => s.health < HURT);
  const horse = useHorse();
  const steal = useCrime((s) => s.mark);
  const snatch = useCrime((s) => s.snatch);
  const foe = useCrime((s) => s.foe);
  const danger = useCrime((s) => s.hostile || s.fight !== null);
  const armed = useArmed();
  const [hurry, setHurry] = useState(INPUT.hurry);
  const [dash, setDash] = useState(INPUT.dash);
  // Taking back what was stolen is no crime: it needs no change of set.
  const mine = !!steal?.startsWith("Take");
  const near = useSettled(!!foe || (!!steal && !mine));
  const about = danger ? "danger" : near ? "near" : "nobody";
  // Which set they asked for, until that changes.
  const [asked, setAsked] = useState<{ in: string; rough: boolean } | null>(
    null,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: forgotten at each change of who is about
  useEffect(() => setAsked(null), [about]);
  const wet = useSwim((s) => s.wet);
  const talking = useGuide((g) => g.open);
  const mode = usePlay((s) => s.mode);
  const afloat = usePlay((s) => s.afloat);
  const aloft = usePlay((s) => s.aloft);
  const indoors = useHomePanel();
  if (!ready || sheet || talking || mode === "table" || indoors) return null;

  const water = wet || afloat;
  const here = promptDoes(hint);
  const other = promptDoes(alt);
  const able = !aloft && mode === null && !water;

  const jump: Does = {
    id: "jump",
    word: "JUMP",
    sign: "jump",
    label: "Jump",
    act: () => {
      INPUT.jump = true;
    },
  };
  const haste: Does = water
    ? {
        id: "fast",
        word: "FAST",
        sign: "run",
        label: "Go fast: it costs breath",
        on: dash,
        act: () => {
          INPUT.dash = !dash;
          setDash(!dash);
        },
      }
    : {
        id: "run",
        word: "RUN",
        sign: "run",
        label: "Run",
        on: hurry,
        act: () => {
          INPUT.hurry = !hurry;
          setHurry(!hurry);
        },
      };
  const eat: Does | null =
    bread > 0 && (hungry || hurt)
      ? {
          id: "eat",
          word: "EAT",
          sub: `${bread} left`,
          sign: "loaf",
          label: `Eat a loaf: ${bread} left`,
          tone: "go",
          act: () => lifeActions.act({ type: "eat" }),
        }
      : null;
  const ride: Does | null =
    HORSE_DOES[horse] && here?.sign !== "horse"
      ? {
          id: `horse ${horse}`,
          word: HORSE_DOES[horse] as string,
          sign: "horse",
          label: `Your horse: ${HORSE_DOES[horse]?.toLowerCase()}`,
          act: () => {
            INPUT.horse = true;
          },
        }
      : null;
  const theft: Does | null = steal
    ? {
        id: steal,
        word: mine ? "TAKE" : steal.startsWith("Rob") ? "ROB" : "STEAL",
        sub: mine
          ? "it back"
          : steal.startsWith("Rob")
            ? steal.slice(4)
            : undefined,
        sign: "hand",
        label: steal,
        tone: "bad",
        act: () => {
          CRIME.press = true;
        },
      }
    : null;

  // Something to ride, with or without somebody on it: one press has it.
  const cart = !!snatch && /cart$/.test(snatch);
  const seize: Does | null = snatch
    ? {
        id: snatch,
        word: /^(Pull|Take the)/.test(snatch) ? "SNATCH" : "RIDE",
        sub: cart ? "cart" : "horse",
        sign: cart ? "wheel" : "horse",
        label: snatch,
        tone: snatch.startsWith("Get") ? "go" : "bad",
        act: () => {
          SNATCH.press = true;
        },
      }
    : null;
  // What there is to do just here comes first, but for a fight.
  const lead =
    seize ??
    // Theirs to take back; or somebody lies there, and won't feel it.
    (mine || steal?.startsWith("Empty") ? theft : null) ??
    chief(here) ??
    chief(other) ??
    (horse === "near" ? ride : null);
  const rough =
    able &&
    (asked?.in === about ? asked.rough : danger || (near && lead === null));
  const swap = able && (rough || about !== "nobody");

  // The same in the street and on the sand.
  const blow = (sub?: string): Does => ({
    id: "hit",
    word: armed || mode === "fight" ? "STRIKE" : "PUNCH",
    sub: sub ?? "hold: heavy",
    sign: armed || mode === "fight" ? "sword" : "fist",
    label: `${armed || mode === "fight" ? "Strike" : "Punch"} ${foe ?? ""}: hold for a heavy blow`,
    tone: "bad",
    hold: (on) => {
      if (on) HANDS.fresh = true;
      INPUT.hit = on;
    },
  });
  const kick: Does = {
    id: "kick",
    word: "KICK",
    sign: "boot",
    label: "Kick: it breaks a guard",
    act: () => {
      HANDS.kick = true;
    },
  };
  const block: Does = {
    id: "block",
    word: mode === "fight" ? "SHIELD" : "BLOCK",
    sign: "shield",
    label: `${mode === "fight" ? "Shield" : "Guard"} up: keep it pressed`,
    tone: "blue",
    hold: (on) => {
      INPUT.guard = on;
    },
  };
  const dodge: Does = {
    id: "dodge",
    word: "DODGE",
    sign: "run",
    label: "Spring aside, the way you are going",
    act: () => {
      HANDS.dodge = true;
    },
  };

  let pad: Pad;
  if (aloft) {
    const lift = (way: 1 | -1) => (on: boolean) => {
      INPUT.lift = on ? way : 0;
    };
    pad = {
      big: {
        id: "up",
        word: "UP",
        sign: "up",
        label: "Rise: keep it pressed",
        tone: "go",
        hold: lift(1),
      },
      second: {
        id: "down",
        word: "DOWN",
        sign: "down",
        label: "Come down: keep it pressed",
        tone: "blue",
        hold: lift(-1),
      },
      upper: here,
      upper2: other,
    };
  } else if (mode === "drive")
    pad = {
      big: {
        id: "whip",
        word: "WHIP",
        sign: "whip",
        label: "Whip the horses on: keep it pressed",
        tone: "bad",
        hold: (on) => {
          INPUT.run = on;
        },
      },
      upper2: other,
    };
  else if (mode === "fight")
    pad = {
      big: blow(),
      second: block,
      upper: kick,
      upper2: dodge,
      side: other,
    };
  // In a seat: moving stands them up again, or this does.
  else if (hint && SEATED.includes(hint))
    pad = {
      big: {
        id: "stand",
        word: "STAND",
        sign: "up",
        label: "Stand up",
        act: () => {
          INPUT.jump = true;
        },
      },
      upper: here,
      upper2: other,
    };
  else if (water)
    pad = here
      ? { big: here, upper: haste, upper2: other, side: eat }
      : { big: haste, upper2: other, side: eat };
  else if (rough)
    pad = {
      big: blow(foe ?? undefined),
      // Only the hands are free on a horse, and getting down comes first: a
      // purse can't be reached.
      ...(horse === "riding"
        ? { second: haste, upper: here, upper2: jump, side: ride }
        : {
            second: block,
            upper: kick,
            upper2: dodge,
            // The best way out of a fight is on somebody's horse.
            side: seize ?? here ?? other ?? eat ?? ride,
            far: theft ?? (here ? (other ?? eat) : other ? eat : null),
          }),
    };
  else if (lead) {
    const beside = lead === ride ? eat : (ride ?? eat);
    pad = {
      big: lead,
      second: haste,
      upper: jump,
      upper2: lead === here ? other : (here ?? (lead === other ? null : other)),
      side: lead === theft ? beside : (theft ?? beside),
      // Whoever is beside it can be struck all the same.
      far: near && horse !== "riding" ? blow("") : null,
    };
  } else
    pad = {
      big: jump,
      second: haste,
      upper: here,
      upper2: other ?? (eat && ride ? eat : null),
      side: ride ?? eat,
    };

  return (
    <div className="hidden touch:block">
      <Stick />
      <div className="pointer-events-none absolute bottom-5 right-4 select-none [-webkit-touch-callout:none] max-[379px]:[zoom:0.88] short:bottom-4">
        {(Object.keys(PLACES) as (keyof typeof PLACES)[]).map((k) => (
          <Slot key={k} place={k} does={pad[k]} />
        ))}
        {swap && (
          <button
            type="button"
            aria-label={rough ? "Back to the street buttons" : "Fight or steal"}
            aria-pressed={rough}
            onPointerDown={() => {
              buzz();
              setAsked({ in: about, rough: !rough });
            }}
            onClick={(e) => {
              if (e.detail === 0) setAsked({ in: about, rough: !rough });
            }}
            className={`pointer-events-auto absolute bottom-[9.75rem] right-2 flex size-11 touch-none items-center justify-center rounded-full border-2 text-[var(--card)] active:scale-90 ${rough ? TONES.bad : TONES.plain}`}
          >
            <Sign id="swap" className="size-5" />
          </button>
        )}
      </div>
    </div>
  );
}
