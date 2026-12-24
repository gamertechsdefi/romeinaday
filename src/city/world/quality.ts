/** Best first. "off" renders without the composer at all. */
export const QUALITIES = ["high", "low", "off"] as const;
export type Quality = (typeof QUALITIES)[number];
