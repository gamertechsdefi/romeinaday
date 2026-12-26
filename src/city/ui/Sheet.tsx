"use client";

import { type PointerEvent, type ReactNode, useEffect, useRef } from "react";
import { card } from "./styles";

/** Pulled this far, pixels, and let go, a sheet closes. */
const PULL = 70;

/**
 * A panel over the game: a card in the middle by keyboard; by touch it comes
 * up from the bottom, or in from the side on a phone held sideways, and is
 * put away by pulling its handle down or tapping beside it.
 */
export default function Sheet({
  titleId,
  onClose,
  className = "",
  children,
}: {
  titleId: string;
  onClose: () => void;
  /** Its width by keyboard, and how it scrolls. */
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  // The tap that opened it can end on what is now beside it.
  const since = useRef(0);
  useEffect(() => {
    since.current = performance.now();
  }, []);
  const pull = (e: PointerEvent, over: boolean) => {
    if (from.current === null || !box.current) return;
    const by = Math.max(0, e.clientY - from.current);
    box.current.style.transform = over ? "" : `translateY(${by}px)`;
    if (!over) return;
    from.current = null;
    if (by > PULL) onClose();
  };
  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.25)] p-4 touch:items-end touch:p-0 short:touch:items-stretch short:touch:justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close"
        onClick={() => {
          if (performance.now() - since.current > 400) onClose();
        }}
        className="absolute inset-0 hidden cursor-default touch:block"
      />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`${card} relative flex max-h-full w-full flex-col rounded-md px-5 py-4 text-sm text-[var(--ink)] touch:max-h-[72dvh] touch:animate-[sheet-up_0.24s_ease-out] touch:rounded-b-none touch:rounded-t-2xl touch:pb-[calc(1rem+env(safe-area-inset-bottom))] touch:pt-1 short:touch:max-h-none short:touch:w-[min(26rem,62vw)] short:touch:animate-[sheet-in_0.24s_ease-out] short:touch:rounded-l-2xl short:touch:rounded-r-none short:touch:pr-[calc(1.25rem+env(safe-area-inset-right))] short:touch:pt-4 ${className}`}
      >
        <div
          aria-hidden="true"
          className="hidden shrink-0 touch-none justify-center pb-2 pt-1.5 touch:flex short:touch:hidden"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            from.current = e.clientY;
          }}
          onPointerMove={(e) => pull(e, false)}
          onPointerUp={(e) => pull(e, true)}
          onPointerCancel={(e) => pull(e, true)}
        >
          <span className="h-1.5 w-12 rounded-full bg-[var(--line)]" />
        </div>
        {children}
      </div>
    </div>
  );
}
