/**
 * What the commentator says about a bout, and when: written from the bout
 * itself (show.ts), so it is always about the blow just struck, and the same
 * for everyone listening. No sound here: ui/Commentator.tsx speaks it.
 */
import { AWAY, type Bout, dice, FIRST_BLOW, type Kind, VERDICT } from "./show";

export type Line = {
  /** Seconds into the bout. */
  at: number;
  text: string;
  /**
   * 0 fills a silence, 1 is a blow, 2 can't wait: it cuts off whatever is
   * being said. The others are left out if they'd have to.
   */
  weight: 0 | 1 | 2;
};

const TITLE: Record<Kind, string> = {
  secutor: "the secutor",
  retiarius: "the net fighter",
  murmillo: "the murmillo",
  thraex: "the Thracian",
};

/** One thing worth knowing about each way of fighting. */
const ABOUT: Record<Kind, (n: string) => string> = {
  secutor: (n) =>
    `${n}'s helmet is smooth, so the net can't catch, but he can hardly breathe in it.`,
  retiarius: (n) =>
    `${n} has no helmet and no shield. He lives by his reach and his feet.`,
  murmillo: (n) =>
    `${n} hides behind that great shield. It's heavy, and he will tire.`,
  thraex: (n) =>
    `${n} carries the small shield. He has to be quick to stay out of trouble.`,
};

type Say = (by: string, on: string) => string;
const HIT: Say[] = [
  (by, on) => `Habet! ${by} catches ${on}!`,
  (_, on) => `Oh, that's a clean touch! ${on} felt that one!`,
  (by) => `Straight through the guard! Beautiful work from ${by}!`,
  (_, on) => `${on} is caught! Listen to this crowd!`,
  (by, on) => `${by} gets there first, and ${on} is rocked back!`,
];
const BLOCKED: Say[] = [
  (by, on) => `${by} strikes, and ${on} takes it well.`,
  (_, on) => `Good defence from ${on}.`,
  (by) => `${by} can't find a way through.`,
  (_, on) => `Turned aside by ${on}.`,
];
const DODGED: Say[] = [
  (_, on) => `${on} springs clear!`,
  (by) => `${by} hits nothing but air!`,
  (_, on) => `Lovely footwork from ${on}.`,
  (by, on) => `Too slow from ${by}. ${on} was gone.`,
];
const DOWN: Say[] = [
  (_, on) => `He's down! ${on} is down!`,
  (by, on) => `That's it! ${by} has put ${on} on the sand!`,
  (by) => `What a blow from ${by}! It's all over!`,
];

/** For the quiet moments: early on, late on, and by who is ahead. */
const EARLY = [
  "They circle.",
  "Watch the feet.",
  "Patience, here.",
  "Each of them measuring the other.",
  "Nobody wants to go first.",
  "Hush in the stands.",
  "He's looking for the opening.",
];
const LATE = [
  "Both men are tiring now.",
  "Heavy arms, on both sides.",
  "The sun is no friend out there.",
  "The crowd wants more.",
  "One mistake will end this.",
  "Look how they are breathing.",
  "It can't go on much longer.",
];
const LEVEL = [
  "Nothing between them.",
  "You couldn't pick a winner.",
  "All square so far.",
];
const AHEAD = ["has the better of it.", "looks the stronger.", "is in charge."];

export function linesOf(b: Bout): Line[] {
  const roll = dice(Math.floor(b.sway[0] * 1e9));
  /** Any of them, but never the same one twice running. */
  const last = new Map<unknown, number>();
  const pick = <T>(from: readonly T[]): T => {
    let i = Math.floor(roll() * from.length);
    if (i === last.get(from)) i = (i + 1) % from.length;
    last.set(from, i);
    return from[i];
  };
  const [p, q] = b.fighters;
  const won = b.fighters[b.winner].name;
  const lost = b.fighters[1 - b.winner].name;
  const lines: Line[] = [
    {
      at: 0.6,
      weight: 2,
      text: `Into the arena they come! ${p.name}, ${TITLE[p.kind]}, against ${q.name}, ${TITLE[q.kind]}.`,
    },
    { at: 7.5, weight: 0, text: roll() < 0.5 ? about(p) : about(q) },
    {
      at: 13.5,
      weight: 1,
      text: pick([
        "The umpire steps back. Here we go!",
        "They salute, and we are under way!",
      ]),
    },
  ];

  const touches: [number, number] = [0, 0];
  b.blows.forEach((w, i) => {
    const by = b.fighters[w.by].name;
    const on = b.fighters[1 - w.by].name;
    if (i === b.blows.length - 1) {
      lines.push({ at: b.end + 0.1, weight: 2, text: pick(DOWN)(by, on) });
      return;
    }
    if (w.result === "hit") {
      touches[w.by]++;
      const n = touches[w.by];
      lines.push({
        at: w.at + 0.1,
        weight: 2,
        text:
          n >= 3 && roll() < 0.6
            ? `Again! That's ${n} times now ${by} has caught him!`
            : pick(HIT)(by, on),
      });
    } else
      lines.push({
        at: w.at + 0.1,
        weight: 1,
        text: pick(w.result === "blocked" ? BLOCKED : DODGED)(by, on),
      });
    // Now and then, something for the quiet before the next.
    const next = b.blows[i + 1].at;
    if (next - w.at < 2.6 || roll() < 0.35) return;
    const [x, y] = touches;
    const lead =
      x === y ? pick(LEVEL) : `${x > y ? p.name : q.name} ${pick(AHEAD)}`;
    const r = roll();
    const text = r < 0.3 ? lead : pick(w.at > FIRST_BLOW + 28 ? LATE : EARLY);
    lines.push({ at: w.at + 1.7, weight: 0, text });
  });

  lines.push(
    {
      at: b.end + 2.9,
      weight: 1,
      text: `${lost} raises a finger, and every eye turns to the emperor.`,
    },
    {
      at: b.end + VERDICT + 0.1,
      weight: 2,
      text: `Missum! Xeus lets him go! ${lost} will fight another day.`,
    },
    {
      at: b.end + AWAY + 1.6,
      weight: 1,
      text: `And ${won} takes the palm. ${pick([
        "What a fight.",
        "He has earned it.",
        "Rome will remember that name.",
      ])}`,
    },
    {
      at: b.end + AWAY + 7,
      weight: 0,
      text: "Keep your seats. There's another pair to come.",
    },
  );
  return lines.sort((a, c) => a.at - c.at);

  function about(f: { name: string; kind: Kind }) {
    return ABOUT[f.kind](f.name);
  }
}
