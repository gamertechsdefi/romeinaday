/**
 * Dice in a tavern: everyone at the table puts down a stake, all throw three
 * dice together, and the highest throw takes from each of the others as much
 * as it staked itself (and never more than they did). Alone at the table, one
 * plays the taverner. Pure functions; the server throws for lives.
 */
export const STAKES = [1, 2, 5, 10] as const;
/** From the first stake to the throw, seconds; and how long it lies there. */
export const OPEN_S = 12;
/** Alone against the house there is nobody to wait for. */
export const HOUSE_S = 4;
export const SEATS = 6;
export const HOUSE = "The taverner";

export type Throw = [number, number, number];
export type Seat = { id: string; name: string; stake: number };
export type Thrown = Seat & {
  dice: Throw;
  /** What it brought them: below zero, lost. */
  won: number;
};

/** The table as the players at it are told. */
export type Table = {
  seats: Seat[];
  /** Server time of the throw, ms; 0 when nobody has staked. */
  at: number;
  /** The last throw, and who took it. */
  last: { at: number; thrown: Thrown[]; winner: string } | null;
};

export const sum = (d: Throw) => d[0] + d[1] + d[2];
const one = (roll: () => number) => 1 + Math.floor(roll() * 6);

/** Everyone throws, and again while the best are level. */
export function throwAll(
  seats: readonly Seat[],
  roll: () => number,
): { thrown: Thrown[]; winner: string } {
  let dice: Throw[] = [];
  let best = 0;
  for (let k = 0; k < 40; k++) {
    dice = seats.map(() => [one(roll), one(roll), one(roll)]);
    const top = Math.max(...dice.map(sum));
    best = dice.findIndex((d) => sum(d) === top);
    if (dice.filter((d) => sum(d) === top).length === 1) break;
  }
  const w = seats[best];
  let pot = 0;
  const thrown = seats.map((s, i): Thrown => {
    if (i === best) return { ...s, dice: dice[i], won: 0 };
    const lost = Math.min(s.stake, w.stake);
    pot += lost;
    return { ...s, dice: dice[i], won: -lost };
  });
  thrown[best].won = pot;
  return { thrown, winner: w.id };
}
