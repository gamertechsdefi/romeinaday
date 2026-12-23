"use client";

import { agentAt } from "../people/agents";
import { identify } from "../people/identity";
import { city, useCity } from "../state/store";
import { card, chip } from "./styles";

/** Who the clicked person is, and what they are doing at this hour. */
export default function PersonCard() {
  const index = useCity((s) => s.person);
  const following = useCity((s) => s.following);
  // Hour in quarter steps: enough to update what they're doing.
  const hour = useCity((s) => Math.round(s.hour * 4) / 4);
  const agent = index === null ? undefined : agentAt(index);
  if (!agent) return null;
  const who = identify(agent, hour);
  const out = hour >= agent.start - 0.1 && hour <= agent.end + 0.1;

  return (
    <aside
      aria-label={who.name}
      aria-live="polite"
      className={`${card} pointer-events-auto absolute inset-x-2 bottom-2 rounded-lg px-4 py-3 sm:inset-x-auto sm:bottom-16 sm:left-6 sm:w-80 short:bottom-3`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-[family-name:var(--display)] text-[0.65rem] tracking-[0.18em] text-[var(--terracotta)] uppercase">
            {who.latin}
          </p>
          <h2 className="text-lg leading-tight text-[var(--ink)]">
            {who.name}
          </h2>
          <p className="text-xs text-[var(--ink-soft)]">
            {who.english} · {who.status}
          </p>
        </div>
        <button
          type="button"
          onClick={() => city.selectPerson(null)}
          aria-label="Close"
          title="Close"
          className="-mr-1 -mt-1 rounded px-2 py-1 text-xl leading-none text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
        >
          ×
        </button>
      </div>
      <p className="mt-2 text-sm leading-snug text-[var(--ink)]">
        {out ? who.doing : "Gone indoors for now."}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-[var(--line)]/60 pt-2 text-xs">
        <dt className="text-[var(--ink-soft)]">Earns</dt>
        <dd className="text-[var(--ink)]">{who.pay}</dd>
        <dt className="text-[var(--ink-soft)]">From</dt>
        <dd className="text-[var(--ink)]">{who.origin}</dd>
        <dt className="text-[var(--ink-soft)]">Faith</dt>
        <dd className="text-[var(--ink)]">{who.faith}</dd>
      </dl>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          className={`${chip} whitespace-nowrap`}
          onClick={() => city.follow(!following)}
          aria-pressed={following}
        >
          {following ? "Stop following" : "Follow"}
        </button>
        <span className="text-[0.65rem] text-[var(--ink-soft)]">
          A person of the time, not a historical figure
        </span>
      </div>
    </aside>
  );
}
