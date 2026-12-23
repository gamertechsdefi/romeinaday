/**
 * Who the people in the streets are: their trades, what they wear, what they
 * earn and what they are doing at each hour, and their names. Names follow
 * 4th-century use: since Caracalla made nearly every free man a citizen in
 * 212, a great many families bear his family name, Aurelius; officials and
 * soldiers often bear Constantine's, Flavius; slaves have a single name, often
 * Greek. Pay is from Diocletian's Edict (AD 301) where it lists the trade.
 */
import { hashCell, mulberry32 } from "../lib/geo";
import type { Agent } from "./agents";

/** Undyed wool, cheap dyes and the odd bright one. Purple is for the emperor. */
export const CLOTH = {
  undyed: "#d6ccb8",
  grey: "#9e968a",
  brown: "#7a5c43",
  dark: "#57443a",
  ochre: "#c29a4a",
  madder: "#9c4a36",
  rose: "#b8786a",
  woad: "#5b6e88",
  green: "#6b7a50",
  white: "#ebe5d6",
  soldier: "#8e2f25",
  slave: "#8a7b66",
} as const;
type Cloth = keyof typeof CLOTH;

/** The four racing colours: Greens, Blues, Reds, Whites. */
export const FACTIONS = [
  { latin: "Prasina", english: "the Greens", cloth: "#4f7a3a" },
  { latin: "Veneta", english: "the Blues", cloth: "#3f5f95" },
  { latin: "Russata", english: "the Reds", cloth: "#a63a2a" },
  { latin: "Albata", english: "the Whites", cloth: "#eeeae0" },
] as const;

type Status = "free" | "freed" | "slave" | "child" | "senator" | "soldier";

type Role = {
  latin: string;
  english: string;
  status: Status;
  /** Chance of being a woman. */
  female: number;
  pay: string;
  cloth: Cloth[];
  /** What they are about, by the clock hour. */
  doing: (hour: number, a: Agent) => string;
};

const PLAIN: Cloth[] = [
  "undyed",
  "grey",
  "brown",
  "dark",
  "ochre",
  "madder",
  "woad",
];
const BRIGHTER: Cloth[] = [
  "undyed",
  "ochre",
  "madder",
  "rose",
  "woad",
  "green",
  "white",
];

const byHour =
  (morning: string, midday: string, afternoon: string, evening = afternoon) =>
  (h: number) =>
    h < 11 ? morning : h < 14 ? midday : h < 17.5 ? afternoon : evening;

export const ROLES = {
  baker: {
    latin: "pistor",
    english: "Baker",
    status: "free",
    female: 0.05,
    pay: "50 denarii a day with keep, if employed; bakers are bound to the trade for life, and their sons after them",
    cloth: ["undyed", "white", "grey"],
    doing: byHour(
      "Carrying a basket of loaves to a customer, after a night at the ovens",
      "Going to the Emporium to settle for the next delivery of grain",
      "Heading home to sleep before the night's baking",
    ),
  },
  fuller: {
    latin: "fullo",
    english: "Fuller",
    status: "freed",
    female: 0.1,
    pay: "Paid by the garment",
    cloth: PLAIN,
    doing: byHour(
      "Collecting tunics to clean. Fullers tread wool in vats of urine, collected from jars left in the street",
      "Delivering cleaned and whitened togas",
      "Collecting the jars of urine from the street corners",
    ),
  },
  cobbler: {
    latin: "sutor",
    english: "Shoemaker",
    status: "freed",
    female: 0.05,
    pay: "Paid by the pair: the Edict caps a farmer's boots at 120 denarii",
    cloth: PLAIN,
    doing: byHour(
      "Opening his shop under the insula's arcade",
      "Buying leather from a tanner across the river",
      "Delivering a pair of sandals",
    ),
  },
  carpenter: {
    latin: "faber tignarius",
    english: "Carpenter",
    status: "free",
    female: 0,
    pay: "50 denarii a day with keep",
    cloth: PLAIN,
    doing: byHour(
      "On his way to shore up a sagging insula floor",
      "Buying timber floated down the Tiber",
      "Walking home with his tools",
    ),
  },
  mason: {
    latin: "lapidarius",
    english: "Stonemason",
    status: "free",
    female: 0,
    pay: "50 denarii a day with keep",
    cloth: ["grey", "undyed", "brown"],
    doing: byHour(
      "On his way to the works at the Lateran, Constantine's new basilica",
      "Cutting marble taken from older buildings for reuse",
      "Walking home, white with dust",
    ),
  },
  barber: {
    latin: "tonsor",
    english: "Barber",
    status: "freed",
    female: 0,
    pay: "2 denarii a customer",
    cloth: BRIGHTER,
    doing: byHour(
      "Setting up a stool at a street corner: barbers shave in the open",
      "Trading gossip with a customer",
      "Off to the baths with the day's takings",
    ),
  },
  shopkeeper: {
    latin: "tabernarius",
    english: "Shopkeeper",
    status: "freed",
    female: 0.4,
    pay: "Lives on what the shop takes",
    cloth: BRIGHTER,
    doing: byHour(
      "Taking down the shutters of a shop on the ground floor of an insula",
      "Bargaining with a customer over the price of oil",
      "Closing up the shop and counting the bronze coins",
    ),
  },
  greengrocer: {
    latin: "holitor",
    english: "Greengrocer",
    status: "free",
    female: 0.5,
    pay: "Lives on what the stall takes",
    cloth: PLAIN,
    doing: byHour(
      "Carrying cabbages and leeks in from the market gardens outside the walls",
      "Selling at the market, the Macellum",
      "Walking back out to the gardens with an empty basket",
    ),
  },
  spinner: {
    latin: "lanifica",
    english: "Wool worker",
    status: "free",
    female: 1,
    pay: "Paid by the weight of yarn spun",
    cloth: BRIGHTER,
    doing: byHour(
      "Buying wool to spin at home",
      "Taking finished yarn to a weaver",
      "Fetching water before the evening meal",
    ),
  },
  midwife: {
    latin: "obstetrix",
    english: "Midwife",
    status: "freed",
    female: 1,
    pay: "Paid by the family",
    cloth: BRIGHTER,
    doing: byHour(
      "Called to a birth on the fourth floor of an insula",
      "Buying herbs from a druggist",
      "Going home after a long day's work",
    ),
  },
  innkeeper: {
    latin: "copo",
    english: "Tavern keeper",
    status: "freed",
    female: 0.5,
    pay: "Wine is capped at 8 denarii a sextarius in the Edict",
    cloth: BRIGHTER,
    doing: byHour(
      "Buying wine at the river wharves",
      "Serving hot food and wine at the counter",
      "Lighting the lamps for the evening crowd",
    ),
  },
  water: {
    latin: "aquarius",
    english: "Water carrier",
    status: "slave",
    female: 0.2,
    pay: "A slave: kept, not paid. The Edict pays a free water carrier 25 denarii a day",
    cloth: ["slave", "brown", "undyed"],
    doing: byHour(
      "Carrying water from a public fountain up to the top floors, where no pipes reach",
      "Carrying water from a public fountain up to the top floors, where no pipes reach",
      "Filling jars for the evening at one of the city's 1,352 fountains",
    ),
  },
  servant: {
    latin: "servus",
    english: "Household slave",
    status: "slave",
    female: 0.5,
    pay: "A slave: kept, not paid",
    cloth: ["slave", "undyed", "grey"],
    doing: byHour(
      "Sent to market for the household",
      "Carrying a message across the city for the master",
      "Hurrying home to serve dinner",
    ),
  },
  child: {
    latin: "puer",
    english: "Child",
    status: "child",
    female: 0.5,
    pay: "Too young to be paid; many children work all the same",
    cloth: PLAIN,
    doing: byHour(
      "Walking to school: lessons begin at dawn, in a shop open to the street",
      "Running an errand for the family",
      "Playing knucklebones in the street",
    ),
  },
  teacher: {
    latin: "magister ludi",
    english: "Schoolteacher",
    status: "free",
    female: 0,
    pay: "50 denarii a pupil a month",
    cloth: ["undyed", "grey", "white"],
    doing: byHour(
      "Teaching letters under an awning at the street corner",
      "Lessons are done; off to eat",
      "Walking to the baths",
    ),
  },
  scribe: {
    latin: "librarius",
    english: "Scribe",
    status: "freed",
    female: 0,
    pay: "25 denarii for 100 lines of the best writing",
    cloth: ["undyed", "white", "woad"],
    doing: byHour(
      "Writing letters and contracts for those who cannot",
      "Copying a book for a bookseller",
      "Delivering a finished copy",
    ),
  },
  soldier: {
    latin: "miles cohortis urbanae",
    english: "Soldier of the urban cohorts",
    status: "soldier",
    female: 0,
    pay: "Rations, a little pay, and the emperor's gifts on great occasions",
    cloth: ["soldier"],
    doing: byHour(
      "On patrol. Constantine disbanded the Praetorian Guard in 312; the urban cohorts keep order",
      "Standing guard near the prefect's offices",
      "On patrol through the crowded streets",
    ),
  },
  vigil: {
    latin: "vigil",
    english: "Watchman",
    status: "freed",
    female: 0,
    pay: "Paid by the state",
    cloth: ["dark", "brown"],
    doing: byHour(
      "Going off duty after the night watch",
      "Checking the cisterns and buckets at the station",
      "Going on the night watch: the vigiles patrol for fires with buckets, axes and blankets",
    ),
  },
  matron: {
    latin: "matrona",
    english: "Lady of the household",
    status: "free",
    female: 1,
    pay: "Lives on the family's estates",
    cloth: ["white", "rose", "woad", "ochre"],
    doing: byHour(
      "Visiting a friend, with a slave following",
      "On her way to the women's hours at the baths",
      "Walking home before dark",
    ),
  },
  porter: {
    latin: "saccarius",
    english: "Porter",
    status: "free",
    female: 0,
    pay: "Paid by the sack, at rates set by the guild",
    cloth: ["brown", "undyed", "grey"],
    doing: () =>
      "Carrying a sack of grain from the barges into the warehouses of the Emporium",
  },
  measurer: {
    latin: "mensor frumentarius",
    english: "Grain measurer",
    status: "free",
    female: 0,
    pay: "A guild member, paid by the state",
    cloth: ["white", "undyed"],
    doing: () =>
      "Measuring each load off the barges with a bronze modius, against fraud",
  },
  bargeman: {
    latin: "caudicarius",
    english: "Bargeman",
    status: "free",
    female: 0,
    pay: "A guild member, paid by the load",
    cloth: ["brown", "dark", "woad"],
    doing: () =>
      "Tying up after three days towing a barge upstream from Portus",
  },
  keeper: {
    latin: "horrearius",
    english: "Warehouse keeper",
    status: "freed",
    female: 0,
    pay: "Paid by the warehouse's owner, or by the state",
    cloth: ["undyed", "ochre"],
    doing: () => "Checking the tallies of grain going into store",
  },
  recipient: {
    latin: "plebs frumentaria",
    english: "Dole recipient",
    status: "free",
    female: 0.4,
    pay: "Registered for the free bread dole: a loaf a day",
    cloth: PLAIN,
    doing: () =>
      "Waiting at the steps for the day's free bread. Since Aurelian the dole is baked bread, handed out daily",
  },
  advocate: {
    latin: "advocatus",
    english: "Advocate",
    status: "free",
    female: 0,
    pay: "250 denarii to draw up a petition, 1,000 to plead a case",
    cloth: ["white"],
    doing: byHour(
      "Meeting a client before the courts sit in the basilica",
      "Pleading a case over a disputed inheritance",
      "Walking to the baths",
    ),
  },
  banker: {
    latin: "nummularius",
    english: "Money changer",
    status: "freed",
    female: 0,
    pay: "Takes a fee on each exchange",
    cloth: ["undyed", "ochre", "white"],
    doing: byHour(
      "Testing gold solidi for weight and changing them into bronze",
      "Changing gold for bronze: a solidus is 1/72 of a pound of gold",
      "Closing his table and locking up the coin",
    ),
  },
  senator: {
    latin: "vir clarissimus",
    english: "Senator",
    status: "senator",
    female: 0,
    pay: "Lives on great estates in Italy, Sicily and Africa",
    cloth: ["white"],
    doing: byHour(
      "On his way to the Senate house in the toga, now worn only for state occasions",
      "Hearing petitions from his clients",
      "Going home to dine",
    ),
  },
  idler: {
    latin: "subrostranus",
    english: "Idler",
    status: "free",
    female: 0.1,
    pay: "No trade to speak of",
    cloth: PLAIN,
    doing: byHour(
      "Loitering by the Rostra, swapping the news of the day",
      "Listening to an advocate plead, for the entertainment",
      "Looking for a free meal",
    ),
  },
  bather: {
    latin: "lavator",
    english: "Bather",
    status: "free",
    female: 0.35,
    pay: "Entry to the baths costs a coin or two; the great thermae were cheap or free",
    cloth: BRIGHTER,
    doing: () =>
      "At the baths for the afternoon: exercise, the hot rooms, the cold plunge, and the gossip",
  },
  attendant: {
    latin: "capsarius",
    english: "Cloakroom attendant",
    status: "slave",
    female: 0,
    pay: "2 denarii a bather, to guard their clothes",
    cloth: ["slave", "undyed"],
    doing: () => "Guarding bathers' clothes from thieves",
  },
  spectator: {
    latin: "spectator",
    english: "Racegoer",
    status: "free",
    female: 0.3,
    pay: "Entry to the races is free, paid for by the magistrate holding the games",
    cloth: PLAIN,
    doing: (_h, a) =>
      `At the races, cheering for ${FACTIONS[a.faction ?? 0].english}`,
  },
  traveller: {
    latin: "viator",
    english: "Traveller",
    status: "free",
    female: 0.2,
    pay: "Pays his way in bronze coin at inns along the road",
    cloth: ["brown", "dark", "grey", "ochre"],
    doing: byHour(
      "Setting out down the consular road, past the tombs that line it",
      "Walking into the city on business",
      "Looking for an inn before dark",
    ),
  },
  farmer: {
    latin: "rusticus",
    english: "Farmer",
    status: "free",
    female: 0.25,
    pay: "A farm labourer earns 25 denarii a day with keep",
    cloth: ["brown", "undyed", "dark"],
    doing: byHour(
      "Bringing produce in from the farms for the city's markets",
      "Selling at the market",
      "Walking home with an empty sack",
    ),
  },
  courier: {
    latin: "tabellarius",
    english: "Courier",
    status: "freed",
    female: 0,
    pay: "In the service of the state post",
    cloth: ["woad", "dark"],
    doing: () => "Carrying letters along the road",
  },
  carter: {
    latin: "mulio",
    english: "Carter",
    status: "free",
    female: 0,
    pay: "25 denarii a day with keep; a wagon's freight is 20 denarii a mile",
    cloth: ["brown", "dark", "grey"],
    doing: (h) =>
      h < 9
        ? "Leaving the city before full day. Wheeled carts are banned from the streets between sunrise and the tenth hour"
        : h < 15.9
          ? "Hauling building stone to Constantine's churches: building work is excused from the daytime ban on carts"
          : "The tenth hour has passed and carts may enter the city: bringing in wine, timber and bricks",
  },
  gladiator: {
    latin: "gladiator",
    english: "Gladiator",
    status: "slave",
    female: 0,
    pay: "Owned by the emperor's school. A victor may be given a purse of gold, and after years of fighting, the wooden sword that frees him",
    cloth: ["dark"],
    doing: byHour(
      "Drilling at the wooden post, the palus, with a wooden sword twice as heavy as a real one",
      "Sparring in pairs while the trainer calls out the strokes",
      "Back at it after a meal of barley and beans: gladiators are nicknamed barley-men",
      "Resting in his cell after the day's training",
    ),
  },
  doctor: {
    latin: "doctor",
    english: "Gladiator trainer",
    status: "freed",
    female: 0,
    pay: "Paid by the imperial school; often a veteran who won his own freedom in the arena",
    cloth: ["undyed", "brown", "dark"],
    doing: () => "Walking among the pairs, calling out corrections",
  },
  noble: {
    latin: "clarissimus",
    english: "Senatorial family",
    status: "senator",
    female: 0.45,
    pay: "Lives on great estates in Italy, Sicily and Africa",
    cloth: ["white", "rose", "woad"],
    doing: byHour(
      "Carried in a litter by slaves to the morning call on a patron",
      "Carried in a litter to the baths",
      "Carried home in a litter",
    ),
  },
} satisfies Record<string, Role>;

export type RoleId = keyof typeof ROLES;

export function roleOf(id: RoleId): Role {
  return ROLES[id];
}

export const NOMINA = [
  "Aurelius",
  "Aurelius",
  "Aurelius",
  "Aurelius",
  "Flavius",
  "Valerius",
  "Iulius",
  "Claudius",
  "Fabius",
  "Septimius",
  "Cornelius",
  "Pompeius",
];
export const COGNOMINA_M = [
  "Felix",
  "Victor",
  "Primus",
  "Secundus",
  "Faustus",
  "Maximus",
  "Ianuarius",
  "Fortunatus",
  "Saturninus",
  "Vitalis",
  "Crescens",
  "Rufus",
  "Proculus",
  "Urbanus",
  "Eusebius",
  "Theodorus",
  "Hilarus",
  "Dulcitius",
  "Successus",
  "Severus",
  "Gaudentius",
  "Leontius",
];
export const COGNOMINA_F = [
  "Prima",
  "Secunda",
  "Felicitas",
  "Victoria",
  "Maxima",
  "Fortunata",
  "Ianuaria",
  "Agape",
  "Irene",
  "Tertulla",
  "Severa",
  "Sabina",
  "Vitalis",
  "Restituta",
  "Marcellina",
];
const SLAVE_M = [
  "Eutychus",
  "Hermes",
  "Onesimus",
  "Zosimus",
  "Syrus",
  "Daphnus",
  "Philetus",
  "Anicetus",
  "Chrysanthus",
  "Felix",
];
const SLAVE_F = [
  "Chrysis",
  "Phoebe",
  "Daphne",
  "Tyche",
  "Helpis",
  "Syra",
  "Thallusa",
];
const NOBLE = [
  "Anicius",
  "Ceionius",
  "Valerius",
  "Petronius",
  "Acilius",
  "Aradius",
];

export const ORIGINS = [
  "Born in Rome",
  "Born in Rome",
  "Born in Rome",
  "From the farms of Latium",
  "From Campania",
  "From Africa",
  "From Syria",
  "From Egypt",
  "From Gaul",
  "From Greece",
  "From Spain",
  "From Pannonia, on the Danube",
];
/** Christianity has been legal since 313; most Romans still keep the old gods. */
const FAITHS = [
  "Worships the old gods",
  "Worships the old gods",
  "Worships the old gods",
  "Worships the old gods",
  "Christian",
  "Christian",
  "Jewish, of the community across the Tiber",
  "Devotee of Isis",
];

export type Identity = {
  name: string;
  latin: string;
  english: string;
  status: string;
  pay: string;
  origin: string;
  faith: string;
  doing: string;
};

function pick<T>(list: readonly T[], rng: () => number) {
  return list[Math.floor(rng() * list.length)];
}

const STATUS: Record<Status, (female: boolean) => string> = {
  free: () => "Freeborn citizen",
  freed: (f) => (f ? "Freedwoman" : "Freedman"),
  slave: () => "Slave",
  child: (f) => (f ? "Girl" : "Boy"),
  senator: (f) =>
    f
      ? "Of the senatorial order (clarissima femina)"
      : "Of the senatorial order (vir clarissimus)",
  soldier: () => "Soldier",
};

export function identify(a: Agent, hour: number): Identity {
  const rng = mulberry32(hashCell(a.seed, 9, 17));
  const role = roleOf(a.role);
  const f = a.female;
  let name: string;
  if (role.status === "slave") name = pick(f ? SLAVE_F : SLAVE_M, rng);
  else if (role.status === "senator") {
    const nomen = pick(NOBLE, rng);
    name = `${f ? `${nomen.slice(0, -2)}a` : nomen} ${pick(f ? COGNOMINA_F : COGNOMINA_M, rng)}`;
  } else {
    const nomen = role.status === "soldier" ? "Flavius" : pick(NOMINA, rng);
    name = `${f ? `${nomen.slice(0, -2)}a` : nomen} ${pick(f ? COGNOMINA_F : COGNOMINA_M, rng)}`;
  }
  const english = role.latin === "puer" && f ? "Child" : role.english;
  const latin =
    role.latin === "puer" && f
      ? "puella"
      : f && role.latin === "servus"
        ? "ancilla"
        : role.latin;
  return {
    name,
    latin,
    english,
    status: STATUS[role.status](f),
    pay: role.pay,
    origin: role.status === "child" ? "Born in Rome" : pick(ORIGINS, rng),
    faith: pick(FAITHS, rng),
    doing: role.doing(hour, a),
  };
}
