"use client";

import { LANDMARK_BY_ID } from "../data/landmarks";
import { useCity } from "../state/store";
import { card } from "./styles";

/** The name of the monument under the pointer, beside the cursor. */
export default function HoverTip() {
  const hovered = useCity((s) => s.hovered);
  const pointer = useCity((s) => s.pointer);
  const selected = useCity((s) => s.selected);
  const landmark = hovered ? LANDMARK_BY_ID.get(hovered) : undefined;
  // Hovers from the list carry no pointer position: the outline is enough.
  if (!landmark || (pointer[0] === 0 && pointer[1] === 0)) return null;

  return (
    <div
      role="tooltip"
      className={`${card} pointer-events-none fixed z-10 rounded px-3 py-1.5`}
      style={{ left: pointer[0] + 16, top: pointer[1] + 14 }}
    >
      <p className="text-sm text-[var(--ink)]">{landmark.english}</p>
      <p className="font-[family-name:var(--display)] text-[0.62rem] tracking-[0.16em] text-[var(--terracotta)] uppercase">
        {landmark.latin}
      </p>
      {hovered !== selected && (
        <p className="mt-0.5 text-[0.65rem] italic text-[var(--ink-soft)]">
          Click to explore
        </p>
      )}
    </div>
  );
}
