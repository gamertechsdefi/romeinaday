"use client";

import { useEffect, useState } from "react";
import type { Line } from "../arena/commentary";
import { eventAt } from "../arena/events";
import { showTime } from "../arena/state";
import { venueIn } from "../arena/venues";
import { PLAYER } from "../walk/player";
import { chip } from "./styles";

/** Kept only when the player has turned the voice off. */
const OFF_KEY = "roma.voice.off";
/** A line this late, seconds, is about something already past. */
const STALE = 0.8;

const synth = () =>
  typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : null;

/**
 * An English voice that is on the device: the others send every line to a
 * company's server to be read. A British one if there is a choice.
 */
function chooseVoice() {
  const all = (synth()?.getVoices() ?? []).filter(
    (v) => v.localService && /^en\b/i.test(v.lang),
  );
  const good = [/^Daniel\b/, /^Arthur\b/, /George|Ryan/, /^Alex\b/];
  for (const name of good) {
    const v = all.find((x) => name.test(x.name));
    if (v) return v;
  }
  return (
    all.find((v) => /en[-_]GB/i.test(v.lang)) ??
    all.find((v) => v.default) ??
    all[0] ??
    null
  );
}

function readOff() {
  try {
    return localStorage.getItem(OFF_KEY) !== null;
  } catch {
    return false;
  }
}

/** Phones only let a page speak once it has done so on a tap. */
function useUnlock() {
  useEffect(() => {
    const s = synth();
    if (!s) return;
    const events = ["touchend", "click", "keydown"] as const;
    const unlock = () => {
      for (const e of events) window.removeEventListener(e, unlock, true);
      const silent = new SpeechSynthesisUtterance(" ");
      silent.volume = 0;
      s.speak(silent);
    };
    for (const e of events) window.addEventListener(e, unlock, true);
    return () => {
      for (const e of events) window.removeEventListener(e, unlock, true);
    };
  }, []);
}

/**
 * The commentator: speaks over the fights and the races with the device's
 * own voice, so there is nothing to download. Rendered as the button that
 * turns him off, while the player is inside.
 */
export default function Commentator({ inside }: { inside: boolean }) {
  const [off, setOff] = useState(readOff);
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  useUnlock();

  // Browsers find their voices in their own time.
  useEffect(() => {
    const s = synth();
    if (!s) return;
    const find = () => setVoice(chooseVoice());
    find();
    s.addEventListener?.("voiceschanged", find);
    return () => s.removeEventListener?.("voiceschanged", find);
  }, []);

  useEffect(() => {
    const s = synth();
    if (!s || !voice || off || !inside) return;
    let event: object | null = null;
    let lines: Line[] = [];
    let heard = 0;
    // Held here, or some browsers forget a line half way through it.
    let saying: { u: SpeechSynthesisUtterance; weight: number } | null = null;
    let soon = 0;

    const say = (line: Line) => {
      const u = new SpeechSynthesisUtterance(line.text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = [1, 1.12, 1.2][line.weight];
      u.pitch = [0.95, 1.05, 1.2][line.weight];
      const mine = { u, weight: line.weight };
      const done = () => {
        if (saying === mine) saying = null;
      };
      u.onend = done;
      u.onerror = done;
      const cut = saying !== null;
      saying = mine;
      window.clearTimeout(soon);
      if (!cut) return s.speak(u);
      // Chrome loses a line spoken in the same breath as a cancel.
      s.cancel();
      soon = window.setTimeout(() => s.speak(u), 60);
    };

    const t = window.setInterval(() => {
      const venue = PLAYER.aloft ? null : venueIn(PLAYER.x, PLAYER.z);
      if (document.hidden || !venue) return;
      const now = eventAt(venue.id, showTime());
      if (now.of !== event) {
        event = now.of;
        lines = now.lines();
        heard = 0;
      }
      const from = Math.max(heard, now.t - STALE);
      heard = now.t;
      const due = lines.filter((l) => l.at > from && l.at <= now.t);
      const line = due.sort((a, b) => b.weight - a.weight)[0];
      if (line && (!saying || line.weight === 2)) say(line);
    }, 120);
    const hush = () => {
      if (document.hidden) s.cancel();
    };
    document.addEventListener("visibilitychange", hush);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(soon);
      document.removeEventListener("visibilitychange", hush);
      s.cancel();
    };
  }, [voice, off, inside]);

  if (!voice || !inside) return null;
  return (
    <button
      type="button"
      aria-pressed={!off}
      // Keep the focus off it, or the space bar would press it again.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        try {
          if (off) localStorage.removeItem(OFF_KEY);
          else localStorage.setItem(OFF_KEY, "1");
        } catch {
          // Private browsing: it lasts for this visit.
        }
        setOff(!off);
      }}
      className={`${chip} pointer-events-auto mt-1.5 py-0.5 text-[0.65rem]`}
    >
      Commentary: {off ? "off" : "on"}
    </button>
  );
}
