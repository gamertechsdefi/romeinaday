"use client";

import { useFrame } from "@react-three/fiber";
import {
  Bloom,
  EffectComposer,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { type BloomEffect, ToneMappingMode } from "postprocessing";
import { useRef } from "react";
import { LAMPS } from "./sun";

/** Best first. "off" renders without the composer at all. */
export const QUALITIES = ["high", "low", "off"] as const;
export type Quality = (typeof QUALITIES)[number];

/** Bloom strength once the lamps are fully lit. */
const BLOOM = 0.9;

/**
 * The finishing pass. Bloom lets the lamps glow at dusk (only then: the sky
 * is brighter than white and would smear haze over everything); a tone curve
 * and a light vignette finish the picture. No ambient occlusion: the houses
 * carry their own darkening towards the ground, and screen-space occlusion
 * needs a whole extra render of the city for a difference hard to see.
 */
export default function Effects({
  quality,
}: {
  quality: Exclude<Quality, "off">;
}) {
  const high = quality === "high";
  const bloom = useRef<BloomEffect>(null);
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = BLOOM * LAMPS.value;
  });
  return (
    <EffectComposer key={quality} multisampling={high ? 4 : 0}>
      {[
        // Multisampling antialiases on good GPUs; SMAA is the cheap stand-in.
        ...(high ? [] : [<SMAA key="smaa" />]),
        <Bloom
          key="bloom"
          ref={bloom}
          mipmapBlur
          luminanceThreshold={1}
          luminanceSmoothing={0.2}
          intensity={0}
        />,
        // The renderer's own tone mapping is off while the composer runs.
        // Neutral, not ACES: the haze is mixed in before this pass, and
        // Neutral leaves colours that dim untouched, as the renderer does
        // (it adds fog after tone mapping). ACES would bleach it to milk.
        <ToneMapping key="tone" mode={ToneMappingMode.NEUTRAL} />,
        <Vignette key="vignette" offset={0.35} darkness={0.42} />,
      ]}
    </EffectComposer>
  );
}
