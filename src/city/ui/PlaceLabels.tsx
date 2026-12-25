import type { RefObject } from "react";
import { PLACES } from "../data/places";
import { usePlay } from "../play/state";
import { useCity } from "../state/store";

type Props = {
  /** The scene moves each label into place every frame. */
  layerRef: RefObject<HTMLDivElement | null>;
};

/**
 * Plain DOM labels. They start hidden; LabelProjector, inside the canvas,
 * positions and reveals them by `data-place`.
 */
export default function PlaceLabels({ layerRef }: Props) {
  // Map labels belong to the view from the sky, not the street; and to the
  // balloon.
  const walking = useCity((s) => s.walking && !s.mapOpen);
  const mapOpen = useCity((s) => s.mapOpen);
  const aloft = usePlay((s) => s.aloft);
  return (
    <div
      ref={layerRef}
      className={`pointer-events-none absolute inset-0 select-none overflow-hidden ${mapOpen || (walking && !aloft) ? "hidden" : ""}`}
      aria-hidden="true"
    >
      {PLACES.map((p) => (
        <div
          key={p.key}
          data-place={p.key}
          className="absolute left-0 top-0 flex flex-col items-center whitespace-nowrap text-center leading-tight text-[#fffaf0] opacity-0 transition-opacity duration-500 [text-shadow:0_0_8px_rgba(30,20,10,0.95),0_1px_2px_rgba(30,20,10,0.95)]"
        >
          <span
            className={`font-[family-name:var(--display)] tracking-[0.14em] ${
              p.kind === "hill"
                ? "text-[15px] font-bold"
                : "text-[13px] italic opacity-90"
            }`}
          >
            {p.latin}
          </span>
          <span className="text-[10px] uppercase tracking-[0.18em] opacity-80">
            {p.english}
          </span>
        </div>
      ))}
    </div>
  );
}
