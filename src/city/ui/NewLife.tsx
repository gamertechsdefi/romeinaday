"use client";

import { useState } from "react";
import type { Character, Sex } from "../life/model";
import { lifeActions, useLife } from "../life/store";
import { SKIN_TONES } from "../people/agents";
import { COGNOMINA_F, COGNOMINA_M, NOMINA, ORIGINS } from "../people/identity";
import { HAIR_COLORS, HAIRS } from "../walk/body";
import { FACES } from "../walk/faces";
import { card, chip } from "./styles";

const unique = <T,>(xs: readonly T[]) => [...new Set(xs)];
const FAMILIES = unique(NOMINA);
const PLACES = unique(ORIGINS);
const pick = <T,>(xs: readonly T[]) =>
  xs[Math.floor(Math.random() * xs.length)];
/** Women take the feminine of the family name: Aurelius, Aurelia. */
const feminine = (nomen: string) => `${nomen.slice(0, -2)}a`;

const HAIR_NAMES: Record<string, string> = {
  Hair_SimpleParted: "Parted",
  Hair_Buzzed: "Cropped",
  Hair_Forward: "Combed forward",
  Hair_Curls: "Curled",
  Hair_Shaggy: "Long",
  Hair_Receding: "Receding",
  Hair_Buns: "Side buns",
  Hair_Long: "Loose",
  Hair_Knot: "Knot",
  Hair_Plait: "Plaited",
  Hair_Waves: "Waved",
};

/** A newcomer to Rome: who they are, before they arrive at the Emporium. */
export default function NewLife() {
  const open = useLife((s) => s.creating);
  // The form mounts only when opened, so its random name is drawn in the
  // browser, never during the prerender.
  return open ? <Form /> : null;
}

function Form() {
  const [sex, setSex] = useState<Sex>("male");
  const [nomen, setNomen] = useState(() => pick(FAMILIES));
  const [cognomen, setCognomen] = useState(() => pick(COGNOMINA_M));
  const [skin, setSkin] = useState(1);
  const [face, setFace] = useState(0);
  const [hair, setHair] = useState(0);
  const [hairColor, setHairColor] = useState(0);
  const [origin, setOrigin] = useState(() => pick(PLACES));

  const name = `${sex === "female" ? feminine(nomen) : nomen} ${cognomen}`;
  const hairs = HAIRS[sex];

  const begin = () => {
    const character: Character = {
      name,
      sex,
      skin,
      face,
      hair: hairs[Math.min(hair, hairs.length - 1)],
      hairColor: HAIR_COLORS[hairColor],
      origin,
    };
    lifeActions.begin(character);
  };

  const label =
    "mb-1 block font-[family-name:var(--display)] text-[0.65rem] tracking-[0.16em] text-[var(--terracotta)]";
  const choice = (on: boolean) =>
    `${chip} ${on ? "border-[var(--terracotta)] text-[var(--terracotta)]" : ""}`;

  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.35)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-life-title"
        className={`${card} max-h-full w-full max-w-md overflow-y-auto rounded-md px-5 py-4 text-sm text-[var(--ink)]`}
      >
        <h2
          id="new-life-title"
          className="font-[family-name:var(--display)] text-lg tracking-[0.18em]"
        >
          A LIFE IN ROME
        </h2>
        <p className="mt-1 text-xs italic text-[var(--ink-soft)]">
          You arrive at the Emporium, the river port, with a little money and no
          work. The porters' guild is hiring.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3">
          <div>
            <span className={label}>NAME</span>
            <div className="flex gap-2">
              <select
                value={nomen}
                onChange={(e) => setNomen(e.target.value)}
                aria-label="Family name"
                className="min-w-0 flex-1 rounded border border-[var(--line)] bg-[var(--parchment)]/70 px-2 py-1"
              >
                {FAMILIES.map((n) => (
                  <option key={n} value={n}>
                    {sex === "female" ? feminine(n) : n}
                  </option>
                ))}
              </select>
              <input
                value={cognomen}
                onChange={(e) => setCognomen(e.target.value.slice(0, 20))}
                aria-label="Personal name"
                className="min-w-0 flex-1 rounded border border-[var(--line)] bg-[var(--parchment)]/70 px-2 py-1"
              />
              <button
                type="button"
                className={chip}
                title="Another name"
                onClick={() => {
                  setNomen(pick(FAMILIES));
                  setCognomen(
                    pick(sex === "female" ? COGNOMINA_F : COGNOMINA_M),
                  );
                }}
              >
                ↻
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <div>
              <span className={label}>A MAN OR A WOMAN</span>
              <div className="flex gap-1">
                {(["male", "female"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={sex === s}
                    className={choice(sex === s)}
                    onClick={() => {
                      if (s === sex) return;
                      setSex(s);
                      setHair(0);
                      setFace(0);
                      setCognomen(
                        pick(s === "female" ? COGNOMINA_F : COGNOMINA_M),
                      );
                    }}
                  >
                    {s === "male" ? "Man" : "Woman"}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className={label}>SKIN</span>
              <div className="flex gap-1">
                {SKIN_TONES.map((tone, i) => (
                  <button
                    key={tone}
                    type="button"
                    aria-label={`Skin tone ${i + 1}`}
                    aria-pressed={skin === i}
                    onClick={() => setSkin(i)}
                    className={`size-6 rounded-full border-2 ${skin === i ? "border-[var(--terracotta)]" : "border-transparent"}`}
                    style={{ background: tone }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className={label}>FACE</span>
            <div className="flex flex-wrap gap-1">
              {FACES[sex].map((f, i) => (
                <button
                  key={f.name}
                  type="button"
                  aria-pressed={face === i}
                  className={choice(face === i)}
                  onClick={() => setFace(i)}
                >
                  {f.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <div>
              <span className={label}>HAIR</span>
              <div className="flex flex-wrap gap-1">
                {hairs.map((h, i) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={hair === i}
                    className={choice(hair === i)}
                    onClick={() => setHair(i)}
                  >
                    {HAIR_NAMES[h] ?? h}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className={label}>COLOUR</span>
              <div className="flex gap-1">
                {HAIR_COLORS.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Hair colour ${i + 1}`}
                    aria-pressed={hairColor === i}
                    onClick={() => setHairColor(i)}
                    className={`size-6 rounded-full border-2 ${hairColor === i ? "border-[var(--terracotta)]" : "border-transparent"}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className={label}>FROM</span>
            <select
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              aria-label="Where you come from"
              className="w-full rounded border border-[var(--line)] bg-[var(--parchment)]/70 px-2 py-1"
            >
              {PLACES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            className={chip}
            onClick={() => lifeActions.create(false)}
          >
            Not now
          </button>
          <button
            type="button"
            disabled={!cognomen.trim()}
            onClick={begin}
            className="rounded bg-[var(--terracotta)] px-4 py-1.5 font-[family-name:var(--display)] text-xs font-bold touch:min-h-11 tracking-[0.14em] text-[var(--parchment)] disabled:opacity-50"
          >
            ARRIVE IN ROME AS {name.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
}
