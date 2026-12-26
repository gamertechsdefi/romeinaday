"use client";

import type { RefObject } from "react";
import { useCity } from "../state/store";
import Account from "./Account";
import ArenaHud from "./ArenaHud";
import Chat from "./Chat";
import CityMap from "./CityMap";
import DiceTable from "./DiceTable";
import Discovery from "./Discovery";
import EconomyPanel from "./EconomyPanel";
import Guide from "./Guide";
import HomePanel from "./HomePanel";
import HoverTip from "./HoverTip";
import InfoPanel from "./InfoPanel";
import Landing from "./Landing";
import LifeHud from "./LifeHud";
import Minimap from "./Minimap";
import NewLife from "./NewLife";
import PersonCard from "./PersonCard";
import PlayHud from "./PlayHud";
import RotateHint from "./RotateHint";
import SwimHud from "./SwimHud";
import { card } from "./styles";
import TimeControl from "./TimeControl";
import TouchControls from "./TouchControls";
import WalkHud from "./WalkHud";
import WantedHud from "./WantedHud";

type Props = {
  compassRef: RefObject<HTMLDivElement | null>;
};

export default function Overlay({ compassRef }: Props) {
  // On phones the bottom of the screen holds one sheet at a time.
  const sheet = useCity(
    (s) => s.selected !== null || s.person !== null || s.economyOpen,
  );
  const walking = useCity((s) => s.walking);
  return (
    // Within the notch, the rounded corners and the home bar.
    <div className="pointer-events-none absolute bottom-[env(safe-area-inset-bottom)] left-[env(safe-area-inset-left)] right-[env(safe-area-inset-right)] top-[env(safe-area-inset-top)]">
      {/* From the sky, a compass; on foot the minimap shows north. */}
      <div
        className={`${card} pointer-events-none absolute right-4 top-4 ${walking ? "hidden" : "flex"} size-16 items-center justify-center rounded-full sm:right-6 sm:top-6`}
        title="North"
      >
        <div ref={compassRef} className="relative size-12">
          <svg viewBox="0 0 48 48" className="size-12" aria-hidden="true">
            <text
              x="24"
              y="10"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="#b5532c"
              fontFamily="var(--display)"
            >
              N
            </text>
            <polygon points="24,13 28,26 24,24 20,26" fill="#b5532c" />
            <polygon points="24,41 28,26 24,28 20,26" fill="#6b5a45" />
          </svg>
        </div>
      </div>

      <TouchControls />
      <RotateHint />
      <Landing />
      <InfoPanel />
      <EconomyPanel />
      <PersonCard />
      <HoverTip />
      <TimeControl />
      <WalkHud />
      <LifeHud />
      <Minimap />
      <Discovery />
      <Guide />
      <ArenaHud />
      <SwimHud />
      <PlayHud />
      <WantedHud />
      <Chat />
      <DiceTable />
      <HomePanel />
      <NewLife />
      <CityMap />
      <Account />

      <footer
        className={`${card} pointer-events-none absolute bottom-4 left-4 rounded-md px-3 py-2 text-xs text-[var(--ink-soft)] sm:bottom-6 sm:left-6 ${sheet ? "max-sm:hidden" : ""} ${walking ? "hidden" : ""}`}
      >
        <span className="hidden sm:inline">
          Click a monument to learn its story, or a person to meet them · Drag
          to rotate · Right-drag to pan · Scroll to zoom
        </span>
        <span className="sm:hidden">
          Tap a monument or a person · Drag to rotate · Two fingers to pan and
          zoom
        </span>
      </footer>
    </div>
  );
}
