/**
 * Figures for the economy of Rome around AD 320. Prices and wages come from
 * Diocletian's Edict on Maximum Prices (AD 301), in denarii, the unit of
 * account. The Edict set ceilings that were widely ignored, and prices kept
 * rising after it; here they are the starting point the markets move from.
 */

/** Estimates for the 4th century run from about half a million to a million. */
export const POPULATION = 800_000;

/**
 * Registered recipients of the free bread dole (estimates vary). Since
 * Aurelian, in the 270s, the dole was baked bread handed out daily from
 * steps across the city, with pork, oil and cheap wine besides.
 */
export const DOLE_RECIPIENTS = 120_000;

/** The old monthly ration was five modii of grain. */
export const RATION_MODII_PER_DAY = 5 / 30;

/** Average grain eaten per person per day, children included, in modii. */
export const MODII_PER_PERSON = 0.13;

/** Kilograms of wheat in one (Italian) modius. */
export const KG_PER_MODIUS = 6.5;

/** Kilograms of wheat in the Edict's army modius (about 17.5 litres). */
export const KG_PER_ARMY_MODIUS = 13;

export type GoodId =
  | "wheat"
  | "barley"
  | "wine"
  | "fineWine"
  | "oil"
  | "fineOil"
  | "pork"
  | "salt"
  | "honey";

export type Good = {
  id: GoodId;
  name: string;
  unit: string;
  /** The Edict's price, in denarii. */
  edict: number;
  /** Which stock moves its price; the rest wander a little. */
  follows: "grain" | "oil" | "wine" | null;
};

export const GOODS: Good[] = [
  {
    id: "wheat",
    name: "Wheat",
    unit: "army modius",
    edict: 100,
    follows: "grain",
  },
  {
    id: "barley",
    name: "Barley",
    unit: "army modius",
    edict: 60,
    follows: "grain",
  },
  {
    id: "wine",
    name: "Ordinary wine",
    unit: "sextarius",
    edict: 8,
    follows: "wine",
  },
  {
    id: "fineWine",
    name: "Falernian wine",
    unit: "sextarius",
    edict: 30,
    follows: "wine",
  },
  {
    id: "oil",
    name: "Olive oil, ordinary",
    unit: "sextarius",
    edict: 12,
    follows: "oil",
  },
  {
    id: "fineOil",
    name: "Olive oil, first pressing",
    unit: "sextarius",
    edict: 40,
    follows: "oil",
  },
  { id: "pork", name: "Pork", unit: "pound", edict: 12, follows: null },
  { id: "salt", name: "Salt", unit: "army modius", edict: 100, follows: null },
  {
    id: "honey",
    name: "Honey, best",
    unit: "sextarius",
    edict: 40,
    follows: null,
  },
];

export type Wage = { trade: string; latin: string; pay: string };

/** Daily wages "with keep" (meals provided) unless the Edict says otherwise. */
export const WAGES: Wage[] = [
  { trade: "Farm labourer", latin: "operarius rusticus", pay: "25 a day" },
  { trade: "Mule driver", latin: "mulio", pay: "25 a day" },
  { trade: "Sewer cleaner", latin: "cloacarius", pay: "25 a day" },
  { trade: "Baker", latin: "pistor", pay: "50 a day" },
  { trade: "Carpenter", latin: "faber tignarius", pay: "50 a day" },
  { trade: "Stonemason", latin: "lapidarius", pay: "50 a day" },
  { trade: "Blacksmith", latin: "faber ferrarius", pay: "50 a day" },
  { trade: "Wall painter", latin: "pictor parietarius", pay: "75 a day" },
  { trade: "Figure painter", latin: "pictor imaginarius", pay: "150 a day" },
  { trade: "Barber", latin: "tonsor", pay: "2 a customer" },
  { trade: "Bath cloakroom attendant", latin: "capsarius", pay: "2 a bather" },
  {
    trade: "Elementary teacher",
    latin: "magister institutor litterarum",
    pay: "50 a pupil a month",
  },
  {
    trade: "Teacher of grammar",
    latin: "grammaticus",
    pay: "200 a pupil a month",
  },
  { trade: "Advocate", latin: "advocatus", pay: "1,000 to plead a case" },
];

/** The labourer's wage, for "a day's pay buys…". */
export const LABOURER_WAGE = 25;

/**
 * What the 4th-century Regionary Catalogues (the Curiosum and the Notitia)
 * count in the city's fourteen regions.
 */
export const CATALOGUE: { what: string; latin: string; count: number }[] = [
  { what: "Apartment blocks", latin: "insulae", count: 46_602 },
  { what: "Town houses", latin: "domus", count: 1_790 },
  { what: "Warehouses", latin: "horrea", count: 290 },
  { what: "Bakeries", latin: "pistrina", count: 254 },
  { what: "Public fountains", latin: "lacus", count: 1_352 },
  { what: "Small baths", latin: "balnea", count: 856 },
  { what: "Great baths", latin: "thermae", count: 11 },
];

/**
 * The guilds that kept the city fed. By Constantine's time most were
 * hereditary: a baker's son had to be a baker.
 */
export const GUILDS: { latin: string; english: string; job: string }[] = [
  {
    latin: "navicularii",
    english: "Shippers",
    job: "sail the tax grain from Africa and Egypt to Portus",
  },
  {
    latin: "caudicarii",
    english: "Bargemen",
    job: "tow barges three days up the Tiber to the Emporium",
  },
  {
    latin: "mensores frumentarii",
    english: "Grain measurers",
    job: "measure every load in and out, against fraud",
  },
  {
    latin: "saccarii",
    english: "Porters",
    job: "carry the sacks from the barges into the warehouses",
  },
  {
    latin: "pistores",
    english: "Bakers",
    job: "mill the grain and bake the dole bread",
  },
  {
    latin: "suarii",
    english: "Pork dealers",
    job: "bring in the pigs from southern Italy for the pork dole",
  },
];

/** Building under way in AD 320, which kept carts on the roads by day. */
export const WORKS: { name: string; note: string }[] = [
  {
    name: "Basilica of the Lateran",
    note: "Rome's cathedral, begun by Constantine about 312",
  },
  {
    name: "Saint Peter's on the Vatican",
    note: "Over the apostle's tomb, begun around 319–322",
  },
];
