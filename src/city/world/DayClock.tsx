"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect } from "react";
import { readHash, writeHash } from "../lib/hash";
import { city, getCity, subscribeCity } from "../state/store";
import { FIRST_HOUR, LAST_HOUR } from "./sun";

/** Clock hours that pass per real second while the day runs: dawn to dusk in about a minute. */
const HOURS_PER_SECOND = 0.2;
/** A `#day=` link further on than this is not worth simulating. */
const MAX_LINKED_DAY = 3650;

/**
 * Moves the sun while the day is running and, at dusk, moves on to the next
 * morning: the night's work (bread baked, barges towed) is done by the
 * economy in one step. Reads `#hour=18.5` and `#day=40` links, and keeps
 * `day` in the address bar.
 */
export default function DayClock() {
  useEffect(() => {
    const h = Number(readHash("hour"));
    if (readHash("hour") && Number.isFinite(h)) city.setHour(h);
    const d = Math.floor(Number(readHash("day")));
    if (Number.isFinite(d) && d > 0) city.passDays(Math.min(d, MAX_LINKED_DAY));

    let day = getCity().economy.day;
    return subscribeCity(() => {
      const now = getCity().economy.day;
      if (now === day) return;
      day = now;
      writeHash("day", now > 0 ? String(now) : null);
    });
  }, []);

  useFrame((_, dt) => {
    const { dayRunning, hour } = getCity();
    if (!dayRunning) return;
    // A long stall (a hidden tab) shouldn't jump the sun across the sky.
    const next = hour + Math.min(dt, 0.5) * HOURS_PER_SECOND;
    if (next >= LAST_HOUR) {
      city.passDays(1);
      city.setHour(FIRST_HOUR);
    } else city.setHour(next);
  });

  return null;
}
