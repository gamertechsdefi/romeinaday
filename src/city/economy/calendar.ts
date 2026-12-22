/**
 * The Julian calendar as Rome kept it in AD 320: dates counted back from the
 * Kalends, Nones and Ides, the seven-day planetary week, the festivals with
 * games, and the sailing season. Pure functions of a day number, where day 0
 * is 21 April AD 320, the Parilia, Rome's birthday.
 */

export type CityDate = {
  year: number;
  /** 1–12. */
  month: number;
  day: number;
  /** Days since 1 January of the same year. */
  doy: number;
  /** 0 = dies Solis (Sunday) … 6 = dies Saturni. */
  weekday: number;
};

/** Julian Day Number of a Julian-calendar date. */
function jdn(year: number, month: number, day: number) {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083
  );
}

const START = jdn(320, 4, 21);

export function dateOf(dayNumber: number): CityDate {
  const j = START + dayNumber;
  const c = j + 32082;
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = d - 4800 + Math.floor(m / 10);
  return {
    year,
    month,
    day,
    doy: j - jdn(year, 1, 1),
    weekday: (j + 1) % 7,
  };
}

const LATIN_MONTHS = [
  "Ian.",
  "Feb.",
  "Mart.",
  "Apr.",
  "Mai.",
  "Iun.",
  "Iul.",
  "Aug.",
  "Sept.",
  "Oct.",
  "Nov.",
  "Dec.",
];
const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = [
  "dies Solis",
  "dies Lunae",
  "dies Martis",
  "dies Mercurii",
  "dies Iovis",
  "dies Veneris",
  "dies Saturni",
];

export function roman(n: number) {
  const table: [number, string][] = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [v, s] of table) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

function daysInMonth(year: number, month: number) {
  if (month === 2) return year % 4 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** March, May, July and October keep their Nones on the 7th, Ides on the 15th. */
function nonesOf(month: number) {
  return [3, 5, 7, 10].includes(month) ? 7 : 5;
}

/** Counted inclusively back from the next fixed day: "a.d. XI Kal. Mai.". */
export function latinDate(d: CityDate) {
  const nones = nonesOf(d.month);
  const ides = nones + 8;
  const here = LATIN_MONTHS[d.month - 1];
  const next = LATIN_MONTHS[d.month % 12];
  const before = (n: number, mark: string, month: string) =>
    n === 2 ? `pridie ${mark} ${month}` : `a.d. ${roman(n)} ${mark} ${month}`;
  if (d.day === 1) return `Kal. ${here}`;
  if (d.day < nones) return before(nones - d.day + 1, "Non.", here);
  if (d.day === nones) return `Non. ${here}`;
  if (d.day < ides) return before(ides - d.day + 1, "Id.", here);
  if (d.day === ides) return `Id. ${here}`;
  const len = daysInMonth(d.year, d.month);
  // In a leap year the sixth day before the Kalends of March is counted twice.
  if (d.month === 2 && len === 29) {
    if (d.day === 24) return `a.d. bis VI Kal. ${next}`;
    if (d.day < 24) return before(len - d.day + 1, "Kal.", next);
  }
  return before(len - d.day + 2, "Kal.", next);
}

export function englishDate(d: CityDate) {
  return `${d.day} ${ENGLISH_MONTHS[d.month - 1]} AD ${d.year}`;
}

export function weekdayName(d: CityDate) {
  return WEEKDAYS[d.weekday];
}

type Festival = {
  name: string;
  month: number;
  from: number;
  to: number;
  /** Chariot races in the Circus Maximus, crowds at the Colosseum. */
  games: boolean;
};

/** A selection from the festival calendar of the 4th century. */
const FESTIVALS: Festival[] = [
  { name: "Kalends of January", month: 1, from: 1, to: 3, games: false },
  { name: "Lupercalia", month: 2, from: 15, to: 15, games: false },
  { name: "Ludi Megalenses", month: 4, from: 4, to: 10, games: true },
  { name: "Ludi Cereales", month: 4, from: 12, to: 19, games: true },
  { name: "Parilia, Rome's birthday", month: 4, from: 21, to: 21, games: true },
  { name: "Floralia", month: 4, from: 28, to: 30, games: true },
  { name: "Floralia", month: 5, from: 1, to: 3, games: true },
  { name: "Ludi Apollinares", month: 7, from: 6, to: 13, games: true },
  { name: "Ludi Victoriae Caesaris", month: 7, from: 20, to: 30, games: true },
  { name: "Ludi Romani", month: 9, from: 4, to: 19, games: true },
  { name: "Ludi Plebeii", month: 11, from: 4, to: 17, games: true },
  { name: "Saturnalia", month: 12, from: 17, to: 23, games: false },
];

export function festivalOn(d: CityDate) {
  return (
    FESTIVALS.find(
      (f) => f.month === d.month && d.day >= f.from && d.day <= f.to,
    ) ?? null
  );
}

/**
 * Constantine made the day of the Sun a day of rest for the city's workshops
 * by a law of 7 March 321.
 */
export function isDayOfRest(d: CityDate) {
  if (d.weekday !== 0) return false;
  return d.year > 321 || (d.year === 321 && d.doy >= 65);
}

/** Day of the year in a common year, for the sailing season. */
function doyOf(month: number, day: number) {
  return jdn(321, month, day) - jdn(321, 1, 1);
}

const SEA_OPENS = doyOf(3, 10);
const SEA_SAFE = doyOf(5, 27);
const SEA_RISKY = doyOf(9, 15);
const SEA_CLOSES = doyOf(11, 11);

/**
 * How open the sea is, 0..1. Vegetius gives the safe season as 27 May to
 * 14 September; ships still sailed, fewer and at more risk, from 10 March
 * and until 10 November; between them the sea was closed (mare clausum).
 */
export function seaOpen(d: CityDate) {
  // Leap years shift the day of the year after February by one; it is
  // close enough for a season.
  const t = d.doy;
  if (t < SEA_OPENS || t >= SEA_CLOSES) return 0;
  if (t < SEA_SAFE)
    return 0.3 + (0.7 * (t - SEA_OPENS)) / (SEA_SAFE - SEA_OPENS);
  if (t < SEA_RISKY) return 1;
  return 1 - (0.7 * (t - SEA_RISKY)) / (SEA_CLOSES - SEA_RISKY);
}

export function seaState(d: CityDate) {
  const s = seaOpen(d);
  if (s === 0) return "Mare clausum: the sea is closed";
  if (s === 1) return "Mare apertum: the sailing season";
  return "The sea is open, at some risk";
}

/**
 * How many days of grain the granaries should hold on a date: enough by
 * November to see the city through the closed sea, run down by March.
 */
export function coverDays(d: CityDate) {
  const t = d.doy;
  const year = 365;
  if (t >= SEA_OPENS && t < SEA_CLOSES) {
    return 25 + (125 * (t - SEA_OPENS)) / (SEA_CLOSES - SEA_OPENS);
  }
  const into = (t - SEA_CLOSES + year) % year;
  const winter = year - (SEA_CLOSES - SEA_OPENS);
  return 150 - (125 * into) / winter;
}
