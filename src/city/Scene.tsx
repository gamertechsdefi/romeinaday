"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  lazy,
  type RefObject,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { NeutralToneMapping } from "three";
import CameraRig, { FOV } from "./camera/CameraRig";
import { INITIAL_VIEW } from "./data/layout";
import Districts from "./districts/Districts";
import Highlight from "./landmarks/Highlight";
import Landmarks from "./landmarks/Landmarks";
import { readHash } from "./lib/hash";
import Boats from "./people/Boats";
import People from "./people/People";
import { pickPerson } from "./people/picker";
import { city, useCity } from "./state/store";
import Walker from "./walk/Walker";
import Atmosphere from "./world/Atmosphere";
import DayClock from "./world/DayClock";
import LabelProjector from "./world/LabelProjector";
import { QUALITIES, type Quality } from "./world/quality";
import Roads from "./world/Roads";
import Terrain from "./world/Terrain";
import Tiber from "./world/Tiber";
import Walls from "./world/Walls";

/** Comes in after the city; weak devices never need it. */
const Effects = lazy(() => import("./world/Effects"));

type Props = {
  compassRef: RefObject<HTMLDivElement | null>;
  labelsRef: RefObject<HTMLDivElement | null>;
};

/** Pixel ratio cap per quality: sharp on good GPUs, cheap on weak ones. */
const DPR: Record<Quality, number> = { high: 2, low: 1.5, off: 1 };

/** `#quality=high`, `low` or `off` pins the quality instead of adapting. */
function pinnedQuality(): Quality | null {
  const q = readHash("quality");
  return q && QUALITIES.includes(q as Quality) ? (q as Quality) : null;
}

/**
 * `#debug` logs draw calls and triangles per frame, every few seconds,
 * summed over every pass (shadows and post-processing included).
 */
function RenderStats() {
  const gl = useThree((s) => s.gl);
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
  });
  useEffect(() => {
    if (!window.location.hash.includes("debug")) return;
    gl.info.autoReset = false;
    const t = window.setInterval(() => {
      const n = Math.max(1, frames.current);
      const { calls, triangles } = gl.info.render;
      console.info(
        "render",
        JSON.stringify({
          callsPerFrame: Math.round(calls / n),
          trianglesPerFrame: Math.round(triangles / n),
        }),
      );
      gl.info.reset();
      frames.current = 0;
    }, 3000);
    return () => {
      window.clearInterval(t);
      gl.info.autoReset = true;
    };
  }, [gl]);
  return null;
}

export default function Scene({ compassRef, labelsRef }: Props) {
  // This component only ever renders in the browser (see CityLoader).
  const [pinned] = useState(pinnedQuality);
  const walking = useCity((s) => s.walking);
  const [quality, setQuality] = useState<Quality>(pinned ?? "high");
  // Step down a tier when frames are slow, back up when there's headroom.
  const adapt = (by: 1 | -1) => {
    if (pinned) return;
    setQuality((q) => {
      const i = QUALITIES.indexOf(q) + by;
      return QUALITIES[Math.min(QUALITIES.length - 1, Math.max(0, i))];
    });
  };

  return (
    <Canvas
      shadows
      dpr={[1, DPR[quality]]}
      // The composer antialiases; the canvas's own buffer needn't. (Changing
      // this has no effect once the canvas exists; it only matters at start.)
      gl={{ antialias: quality === "off", powerPreference: "high-performance" }}
      // Same curve as the composer's (see Effects), so tiers look alike.
      onCreated={({ gl }) => {
        gl.toneMapping = NeutralToneMapping;
      }}
      // A click on no monument may still find a person; on nothing, it
      // lets go of the one picked.
      onPointerMissed={(e) => {
        if (!pickPerson(e.clientX, e.clientY)) city.selectPerson(null);
      }}
      camera={{
        position: INITIAL_VIEW.position,
        fov: FOV,
        near: 5,
        far: 40000,
      }}
    >
      <PerformanceMonitor
        onDecline={() => adapt(1)}
        onIncline={() => adapt(-1)}
        flipflops={3}
        onFallback={() => setQuality(pinned ?? "low")}
      />
      <Atmosphere />
      <Terrain />
      <Tiber />
      <Roads />
      <Walls />
      <Districts />
      <Landmarks />
      <People quality={quality} />
      <Boats />
      <Highlight />
      <LabelProjector layerRef={labelsRef} />
      {/* The street camera follows the player; the sky camera orbits. */}
      {walking ? <Walker /> : <CameraRig compassRef={compassRef} />}
      <DayClock />
      {quality !== "off" && (
        <Suspense fallback={null}>
          <Effects quality={quality} />
        </Suspense>
      )}
      <RenderStats />
    </Canvas>
  );
}
