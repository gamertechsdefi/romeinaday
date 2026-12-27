import { GAME } from "../names";

export default function Loader() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--parchment)] text-[var(--ink)]">
      <p className="font-[family-name:var(--display)] text-center text-3xl font-bold tracking-[0.2em] sm:text-4xl">
        {GAME.toUpperCase()}
      </p>
      <p className="text-sm italic text-[var(--ink-soft)]">
        Laying the foundations…
      </p>
    </div>
  );
}
