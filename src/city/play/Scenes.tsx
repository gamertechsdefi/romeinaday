"use client";

import { useFrame } from "@react-three/fiber";
import { lazy, Suspense, useState } from "react";
import { RING } from "../arena/ring";
import { BATHS } from "../baths/plan";
import { landings } from "../boat/place";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import Stalls from "./Stalls";
import { usePlay } from "./state";

/** Each fetched on coming near the place it belongs to. */
const House = lazy(() => import("../baths/House"));
const Landings = lazy(() => import("../boat/Landings"));
const Opponent = lazy(() => import("../arena/Opponent"));
const FishingLine = lazy(() => import("../fish/Line"));

const NEAR = 380;
const FAR = 520;

type Near = { baths: string | null; river: boolean; ring: boolean };

/** What there is to play at, and what it takes, near the player. */
export default function Scenes({ walk }: { walk: Walk }) {
  const [near, setNear] = useState<Near>({
    baths: null,
    river: false,
    ring: false,
  });
  const fishing = usePlay((s) => s.mode === "line");
  const afloat = usePlay((s) => s.afloat);
  useFrame(() => {
    const { x, z } = PLAYER;
    const within = (p: { x: number; z: number }, was: boolean) =>
      Math.hypot(p.x - x, p.z - z) < (was ? FAR : NEAR);
    const baths = BATHS.find((b) => within(b, near.baths === b.id))?.id ?? null;
    // Once by the river they stay: the jetties are stood on.
    const river = near.river || landings().some((l) => within(l, false));
    const ring = Object.values(RING).some((r) => within(r, near.ring));
    if (baths !== near.baths || river !== near.river || ring !== near.ring)
      setNear({ baths, river, ring });
  });
  const house = BATHS.find((b) => b.id === near.baths);
  return (
    <>
      <Stalls walk={walk} />
      <Suspense fallback={null}>
        {house && <House key={house.id} baths={house} walk={walk} />}
      </Suspense>
      <Suspense fallback={null}>
        {(near.river || afloat) && <Landings />}
      </Suspense>
      <Suspense fallback={null}>{near.ring && <Opponent />}</Suspense>
      <Suspense fallback={null}>{fishing && <FishingLine />}</Suspense>
    </>
  );
}
