/**
 * The walker's prompts ("E · Buy a loaf (5 denarii)") as buttons for a thumb:
 * one word, a sign, and the price or the place under it. A new prompt needs a
 * line in RULES; without one, its first word is shown.
 */
import type { SignId } from "./Signs";

export type Deed = {
  key: "E" | "R";
  word: string;
  sub?: string;
  sign: SignId;
  /** Against the law, or giving up. */
  bad?: boolean;
  /** The whole prompt, for a screen reader. */
  text: string;
};

/** The first that fits. */
const RULES: [RegExp, string, SignId, "bad"?][] = [
  [/^(Take|Go to) a seat/, "SIT", "seat"],
  [/^Drive a chariot/, "DRIVE", "wheel"],
  [/^Fight in the arena/, "FIGHT", "sword"],
  [/^(Practise|Get down and practise)/, "TRAIN", "sword"],
  [
    /^(Leave the (race|sand|show)|Go back (outside|to the street))/,
    "LEAVE",
    "door",
  ],
  [/^Yield/, "YIELD", "hand", "bad"],
  [/^Step ashore/, "ASHORE", "out"],
  [/^Climb out/, "CLIMB", "out"],
  [/^Step out/, "GET OUT", "out"],
  [/^Dive in/, "DIVE", "drop"],
  [/^(Get into your boat|(Take|Hire) a skiff)/, "ROW", "boat"],
  [/^Fly back/, "RETURN", "balloon"],
  [/^Go up in the balloon/, "FLY", "balloon"],
  [/^Trade in/, "TRADE", "coin"],
  [/^Stop at the cook/, "EAT", "loaf"],
  [/^Stop at the barber/, "SHAVE", "seat"],
  [/^See the banker/, "BANK", "box"],
  [/^See the armourer/, "SHOP", "sword"],
  [/^Hide here/, "HIDE", "eye"],
  [/^Get down from the cart/, "GET OFF", "wheel"],
  [/^Get down from/, "GET OFF", "horse"],
  [/^(Borrow a|Get on your|Hire a) horse/, "RIDE", "horse"],
  [/^Steal/, "STEAL", "hand", "bad"],
  [/^Read the notices/, "READ", "scroll"],
  [/^Swim in the race/, "RACE", "drop"],
  [/^Watch from close/, "CLOSER", "eye"],
  [/^Back to your seat/, "BACK", "seat"],
  [/^Buy a loaf/, "BUY", "loaf"],
  [/^(Ask (the baker )?for work|Leave the baker)/, "WORK", "sack"],
  [/^Take a basket/, "TAKE", "loaf"],
  [/^Lift a sack/, "LIFT", "sack"],
  [/^Hand over/, "GIVE", "sack"],
  [/^Open your strongbox/, "BOX", "box"],
  [/^Go (up )?to bed/, "SLEEP", "moon"],
  [/^Lie down/, "REST", "moon"],
  [/^Rent a room/, "RENT", "door"],
  [/^Visit/, "VISIT", "scroll"],
  [/^Advertise/, "INFO", "scroll"],
  [/^Speak with/, "TALK", "talk"],
  [/^Furnish/, "HOME", "home"],
  [/^Sweep/, "SWEEP", "broom"],
  [/^Eat at/, "EAT", "loaf"],
  [/pray$/, "PRAY", "hand"],
  [/^Pull it in/, "PULL", "hook"],
  [/^Put the rod/, "STOP", "hook"],
  [/^Join the dice/, "DICE", "dice"],
  [/^Sell/, "SELL", "coin"],
  [/^Have one fried/, "COOK", "fire"],
  [/^Cast a line/, "FISH", "hook"],
  [/^Go in to the baths/, "BATHE", "drop"],
  [/^Go to/, "GO", "out"],
];

/** Null for a prompt that is only something to read. */
export function deedOf(hint: string | null): Deed | null {
  const m = hint && /^([ER]) · (.*)$/.exec(hint);
  if (!m) return null;
  const key = m[1] as "E" | "R";
  const text = m[2];
  const rule = RULES.find(([is]) => is.test(text));
  const money = /\((win |\+)?(\d+) denarii/.exec(text);
  const to = /^(?:Go to|Visit) (?!a |bed)(.+)$/.exec(text);
  return {
    key,
    text,
    word: rule?.[1] ?? text.split(" ")[0].toUpperCase(),
    sign: rule?.[2] ?? "hand",
    bad: rule?.[3] === "bad",
    sub: money ? `${money[1] ? "+" : ""}${money[2]} d` : to?.[1],
  };
}
/** Whether RULES knows it. */
export const known = (text: string) => RULES.some(([is]) => is.test(text));
