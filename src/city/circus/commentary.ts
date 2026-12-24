/** What the commentator says about a race, and when (see arena/commentary.ts). */
import type { Line } from "../arena/commentary";
import { dice } from "../arena/show";
import {
  LAPS,
  lapAt,
  momentsOf,
  OFF,
  type Race,
  runAt,
  standing,
  TEAMS,
} from "./race";

const QUIET = [
  "Listen to those hooves.",
  "Four horses each, and one pair of hands.",
  "The reins are tied round his waist. He carries a knife to cut free.",
  "Dust everywhere now.",
  "The inside is the short way round, and the dangerous one.",
  "Hold them back, hold them back. There's a long way to go.",
  "Every colour in these stands is on its feet.",
];
const TURN = [
  "Into the turn. This is where races are lost.",
  "Round the posts they go, wheel to wheel!",
  "Tight at the turning post!",
];

export function raceLines(race: Race): Line[] {
  const roll = dice(race.id + 9000);
  const quiet = [...QUIET].sort(() => roll() - 0.5);
  const turns = [...TURN].sort(() => roll() - 0.5);
  const name = (i: number) => race.drivers[i];
  const team = (i: number) => `the ${TEAMS[i].name}`;
  const lines: Line[] = [
    {
      at: 0.8,
      weight: 2,
      text: `Four teams at the gates. ${[1, 2, 0, 3].map((i) => `${name(i)} for ${team(i)}`).join(", ")}.`,
    },
    { at: OFF - 1.6, weight: 0, text: "Watch the emperor's cloth." },
    { at: OFF + 0.1, weight: 2, text: "The cloth is down, and they're off!" },
  ];
  const moments = momentsOf(race);
  let leads = 0;
  const first = Math.floor(roll() * 5);
  /** A lead taken, said another way each time. */
  const taking = (a: string, b: string, colour: string) =>
    [
      `${a} goes through! The ${colour} lead!`,
      `Here comes ${a}, past ${b}!`,
      `A new leader! ${a}, for the ${colour}!`,
      `${b} is caught! ${a} has the lead!`,
      `And now it's ${a}! What a race this is!`,
    ][(first + leads) % 5];
  for (const m of moments) {
    const [a, b] = standing(race, m.at + 0.1);
    if (m.kind === "lead") {
      leads++;
      lines.push({
        at: m.at,
        weight: leads === 1 ? 1 : 2,
        text:
          leads === 1
            ? `First to the inside is ${name(a)}, for ${team(a)}.`
            : taking(name(a), name(b), TEAMS[a].name),
      });
    } else if (m.kind === "lap") {
      const lap = lapAt(race, m.at);
      lines.push({
        at: m.at,
        weight: 1,
        text:
          lap === LAPS
            ? `The last lap! ${name(a)} from ${name(b)}.`
            : `Lap ${lap === 2 ? "two" : lap}. ${name(a)} leads, then ${name(b)}.`,
      });
    } else if (m.kind === "wreck") {
      lines.push(
        {
          at: m.at + 0.2,
          weight: 2,
          text: `Oh! A wheel has gone! ${name(m.team)} is out of the race!`,
        },
        {
          at: m.at + 5,
          weight: 1,
          text: `He's on his feet, thank the gods. Hard luck for ${team(m.team)}.`,
        },
      );
    } else if (m.kind === "last") {
      lines.push(
        {
          at: m.at,
          weight: 2,
          text: `Out of the last turn! ${name(a)} leads, ${name(b)} is coming!`,
        },
        {
          at: m.at + 7.5,
          weight: 1,
          text: "Every horse flat out! It's between these two!",
        },
      );
    } else {
      const [won, next] = race.order;
      const close = runAt(race, won, m.at) - runAt(race, next, m.at) < 3.5;
      lines.push(
        {
          at: m.at + 0.1,
          weight: 2,
          text: `${name(won)} wins it! ${name(won)}, for ${team(won)}!`,
        },
        {
          at: m.at + 5.5,
          weight: 1,
          text: close
            ? `By a head! ${name(next)} was so nearly there.`
            : `${name(next)} is second, for ${team(next)}.`,
        },
        {
          at: m.at + 12,
          weight: 0,
          text: "Stay where you are. The next teams are being harnessed.",
        },
      );
    }
  }
  const end = race.home[race.order[0]];
  // The turns, and something for the long straights between.
  for (let t = OFF + 22, k = 0; t < end - 20; t += 11, k++) {
    const fill = k % 3 === 1 ? turns.shift() : quiet.shift();
    if (fill) lines.push({ at: t + roll() * 3, weight: 0, text: fill });
  }
  return lines.sort((a, b) => a.at - b.at);
}
