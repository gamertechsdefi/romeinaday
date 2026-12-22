"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import Loader from "./ui/Loader";
import Overlay from "./ui/Overlay";
import PlaceLabels from "./ui/PlaceLabels";

// three.js reads `window` on import and the 3D code is large: load it in the
// browser only, in its own chunk, behind a loading screen.
const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => <Loader />,
});

export default function CityLoader() {
  const compassRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#dad9d0]">
      <Scene compassRef={compassRef} labelsRef={labelsRef} />
      <PlaceLabels layerRef={labelsRef} />
      <Overlay compassRef={compassRef} />
    </div>
  );
}
