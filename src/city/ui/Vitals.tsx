/** The needs and the purse, as every panel shows them. */

const ICONS = {
  // A heart.
  health: (
    <path
      d="M10 16.5C4.8 12.7 3 10.3 3 7.7 3 5.6 4.6 4 6.6 4c1.4 0 2.7.8 3.4 2 .7-1.2 2-2 3.4-2C15.4 4 17 5.6 17 7.700c0 2.6-1.8 5-7 8.800Z"
      fill="currentColor"
    />
  ),
  // A round loaf, scored.
  fed: (
    <path
      d="M3 11.5C3 7.9 6.1 5.5 10 5.5s7 2.4 7 6c0 1.4-1 2-2.2 2H5.2C4 13.5 3 12.9 3 11.5Zm4.2-3.2 1.3 2.4m1.5-3 1 2.6m1.8-2.1.8 2.3"
      fill="currentColor"
      stroke="var(--parchment)"
      strokeWidth="0.9"
      strokeLinecap="round"
    />
  ),
  // The moon.
  rested: (
    <path
      d="M13.5 3.5a6.5 6.5 0 1 0 3 9.6 5.2 5.2 0 0 1-3-9.6Z"
      fill="currentColor"
    />
  ),
} as const;

/** Colour of a need by how full it is: well, wanting, or in trouble. */
function tone(value: number) {
  if (value >= 60)
    return { bar: "from-[#5f7041] to-[#8a9a5b]", ink: "#5f7041" };
  if (value >= 30)
    return { bar: "from-[#a87a16] to-[#d4a53a]", ink: "#a07a1c" };
  return { bar: "from-[#8e2f25] to-[#c4553a]", ink: "#8e2f25" };
}

/** One need: its sign, a segmented bar that eases to its level, the number. */
export function Vital({
  kind,
  label,
  low,
  value,
}: {
  kind: keyof typeof ICONS;
  label: string;
  low: string;
  value: number;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const t = tone(v);
  const danger = v < 25;
  return (
    <div className="flex items-center gap-2" title={`${label}: ${v} of 100`}>
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 bg-[var(--parchment)]"
        style={{ borderColor: t.ink, color: t.ink }}
      >
        <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
          {ICONS[kind]}
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between text-[0.62rem] tracking-[0.12em]">
          <span className="text-[var(--ink-soft)]">{danger ? low : label}</span>
          <span className="font-semibold tabular-nums" style={{ color: t.ink }}>
            {v}
          </span>
        </div>
        <div
          aria-hidden="true"
          className="relative mt-0.5 h-2.5 overflow-hidden rounded-full border border-[var(--line)]/80 bg-[rgba(43,33,24,0.12)] shadow-[inset_0_1px_2px_rgba(43,33,24,0.25)]"
        >
          <div
            className={`h-full rounded-full bg-gradient-to-r ${t.bar} shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-[width] duration-700 ease-out ${danger ? "animate-[vital-low_1.1s_ease-in-out_infinite]" : ""}`}
            style={{ width: `${v}%` }}
          />
          {/* Notches every tenth, so a change reads at a glance. */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), rgba(246,238,219,0.55) calc(10% - 1px) 10%)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
/** What is in the purse. */
export function Purse({ denarii }: { denarii: number }) {
  return (
    <span
      className="flex shrink-0 items-center gap-1 rounded-full border border-[#a07a1c]/60 bg-[#f3e2b0] py-0.5 pl-0.5 pr-2 font-semibold tabular-nums text-[#5a4410]"
      title="Denarii in your purse"
    >
      <span
        aria-hidden="true"
        className="flex size-5 items-center justify-center rounded-full bg-gradient-to-br from-[#e6bf55] to-[#a07a1c] text-[0.6rem] font-bold text-[#fff6dc]"
      >
        d
      </span>
      {denarii}
    </span>
  );
}
