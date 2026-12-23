"use client";

import { useEffect, useRef, useState } from "react";
import { lifeActions, useLife } from "../life/store";
import { CHAT_MAX } from "../net/protocol";
import { card } from "./styles";

/** Lines stay on screen this long after they are said, unless the box is open. */
const SHOWN_FOR = 20_000;

/**
 * Talk with the others in this instance of the city: Enter to speak, Enter
 * to send, Esc to stop. What is said also shows over the speaker's head.
 */
export default function Chat() {
  const living = useLife((s) => s.living);
  const lines = useLife((s) => s.chat);
  const instance = useLife((s) => s.instance);
  const status = useLife((s) => s.status);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [, setNow] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  // Enter opens the box (unless typing somewhere already).
  useEffect(() => {
    if (!living) return;
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing =
        el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
      if (e.key === "Enter" && !typing) {
        e.preventDefault();
        // The box is always there, only hidden: focus it now, so no key
        // typed straight after Enter is lost.
        input.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [living]);

  // Let old lines fade: re-render now and then.
  useEffect(() => {
    if (!living) return;
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(t);
  }, [living]);

  if (!living) return null;
  const recent = open
    ? lines.slice(-12)
    : lines.filter((l) => Date.now() - l.at < SHOWN_FOR).slice(-5);

  return (
    <div className="pointer-events-auto absolute bottom-48 left-4 w-80 sm:bottom-24 max-w-[calc(100vw-2rem)] text-xs sm:left-6">
      {recent.length > 0 && (
        <ul
          aria-live="polite"
          aria-label="What people are saying"
          className={`${card} mb-1 max-h-48 overflow-y-auto rounded px-3 py-2`}
        >
          {recent.map((l) => (
            <li key={l.id} className="py-0.5 text-[var(--ink)]">
              <span className="font-semibold">{l.name}:</span> {l.text}
            </li>
          ))}
        </ul>
      )}
      <form
        className={open ? "" : "sr-only"}
        onSubmit={(e) => {
          e.preventDefault();
          lifeActions.say(text);
          setText("");
          setOpen(false);
          input.current?.blur();
        }}
      >
        <input
          ref={input}
          value={text}
          maxLength={CHAT_MAX}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setText("");
              setOpen(false);
              input.current?.blur();
            }
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            if (!text) setOpen(false);
          }}
          aria-label="Say something"
          placeholder={`Say something to ${instance?.name ?? "Rome"}…`}
          className={`${card} w-full rounded px-3 py-1.5 text-[var(--ink)] outline-none`}
        />
      </form>
      {!open && (
        <p className="text-[0.65rem] text-[var(--parchment)] [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]">
          {status === "online"
            ? `${instance?.name ?? "Rome"} · ${instance ? `${instance.players} of ${instance.capacity}` : ""} · Enter to talk`
            : "Reconnecting to the city…"}
        </p>
      )}
    </div>
  );
}
