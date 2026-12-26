/** What the results board says at a moment of a race. No three.js. */
import {
  FINISH,
  LAPS,
  lapOf,
  OFF,
  PACE,
  type Race,
  runAt,
  TEAMS,
} from "./race";

/** The player's own car in a race of theirs. */
export type Mine = {
  team: number;
  /** Metres run, and the watch at the line (0 until then). */
  run: number;
  home: number;
};
export type Result = { team: number; name: string; note: string };
export type Results = { title: string; rows: Result[] };

const clock = (s: number) => {
  // In tenths first, or 59.96 would read 0:60.0.
  const n = Math.round(s * 10);
  return `${Math.floor(n / 600)}:${((n % 600) / 10).toFixed(1).padStart(4, "0")}`;
};

export function resultsAt(race: Race, t: number, mine: Mine | null): Results {
  const all = TEAMS.map((_, team) => {
    const own = mine?.team === team ? mine : null;
    const home = own ? own.home || Number.POSITIVE_INFINITY : race.home[team];
    return {
      team,
      name: own ? "You" : race.drivers[team],
      run: own ? own.run : runAt(race, team, t),
      home,
      done: t >= home,
      out: race.wreck?.team === team && t > race.wreck.at,
    };
  });
  if (t < OFF)
    return {
      title: "AT THE GATES",
      rows: all.map(({ team, name }) => ({ team, name, note: "" })),
    };
  all.sort(
    (a, b) =>
      Number(a.out) - Number(b.out) ||
      Number(b.done) - Number(a.done) ||
      (a.done ? a.home - b.home : b.run - a.run),
  );
  const first = all[0];
  // When each crosses, or would at the pace.
  const due = (c: (typeof all)[number]) =>
    c.done ? c.home : t + Math.max(0, FINISH - c.run) / PACE;
  return {
    title: first.done ? "RESULT" : `LAP ${lapOf(first.run)} OF ${LAPS}`,
    rows: all.map((c, i) => ({
      team: c.team,
      name: c.name,
      note: c.out
        ? "OUT"
        : i > 0
          ? `+${(due(c) - due(first)).toFixed(1)}`
          : first.done
            ? clock(first.home - OFF)
            : "",
    })),
  };
}
