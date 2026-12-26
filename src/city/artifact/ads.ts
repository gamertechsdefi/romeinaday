/**
 * What hangs in the city's ad placements: read at runtime from
 * /ads/ads.json, so creatives change without a rebuild. A slot with nothing
 * booked shows a placeholder giving its size, and E there offers the
 * `contact` link (to book it), if one is set.
 *
 * {
 *   "contact": "mailto:ads@example.com",
 *   "slots": {
 *     "hall-screen": {
 *       "image": "/ads/hall-screen.jpg",
 *       "href": "https://example.com",
 *       "sponsor": "Example",
 *       "alt": "What the picture shows",
 *       "from": "2027-01-01",
 *       "until": "2027-01-31"
 *     },
 *     "colosseum-wall": [{ ... }, { ... }]
 *   }
 * }
 *
 * `from` and `until` are optional, the first and last day it hangs (UTC). A
 * list of up to BRANDS takes turns, TURN seconds each, by the clock, so that
 * everyone sees the same one.
 *
 * Images must be served from this site (public/ads/) or with CORS allowed,
 * to be drawn in WebGL. Slot ids and sizes are in plan.ts (AD_SLOTS), in
 * homes/plan.ts (BANNERS), arena/wall.ts (WALL_SLOT), circus/track.ts
 * (TRACK_SLOT) and hoardings.ts (HOARDINGS).
 */

export type Creative = {
  image: string;
  href?: string;
  sponsor?: string;
  alt?: string;
  /** When it hangs, ms: from the start of its first day to the end of its last. */
  from: number;
  until: number;
};

export type AdBook = {
  contact?: string;
  slots: Record<string, Creative[]>;
};

/** Seconds each brand has a placement, and the most that share one. */
export const TURN = 30;
export const BRANDS = 4;

const EMPTY: AdBook = { slots: {} };
let book: AdBook = EMPTY;
let loading: Promise<AdBook> | null = null;

/** Only links that open a web page or an email. */
export function safeLink(href: unknown): string | null {
  if (typeof href !== "string" || !href.trim()) return null;
  try {
    const u = new URL(href, window.location.href);
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}

const DAY = 86_400_000;
/** The start of a day written YYYY-MM-DD; `none` when left out, NaN if it
 * can't be read. */
function dayOf(raw: unknown, none: number) {
  if (raw === undefined || raw === null || raw === "") return none;
  return typeof raw === "string" && /^\d{4}-\d\d-\d\d$/.test(raw)
    ? Date.parse(`${raw}T00:00:00Z`)
    : Number.NaN;
}

function creative(raw: unknown): Creative | null {
  const c = raw as Record<string, unknown> | null;
  if (!c || typeof c.image !== "string") return null;
  const from = dayOf(c.from, Number.NEGATIVE_INFINITY);
  const until = dayOf(c.until, Number.POSITIVE_INFINITY) + DAY;
  // Better not hung at all than hung on the wrong days.
  if (Number.isNaN(from) || Number.isNaN(until)) {
    console.warn(`ads.json: dates must be YYYY-MM-DD (${c.image})`);
    return null;
  }
  return {
    image: c.image,
    href: safeLink(c.href) ?? undefined,
    sponsor: typeof c.sponsor === "string" ? c.sponsor.slice(0, 60) : undefined,
    alt: typeof c.alt === "string" ? c.alt.slice(0, 200) : undefined,
    from,
    until,
  };
}

export function readBook(raw: unknown): AdBook {
  const r = raw as { contact?: unknown; slots?: unknown } | null;
  const slots: Record<string, Creative[]> = {};
  if (r?.slots && typeof r.slots === "object") {
    for (const [id, c] of Object.entries(r.slots)) {
      const list = (Array.isArray(c) ? c : [c]).flatMap((k) => {
        const made = creative(k);
        return made ? [made] : [];
      });
      if (list.length) slots[id] = list;
    }
  }
  return { contact: safeLink(r?.contact) ?? undefined, slots };
}

/** The booked creatives (fetched once). */
export function loadAds(): Promise<AdBook> {
  loading ??= fetch("/ads/ads.json", { cache: "no-cache" })
    .then((res) => (res.ok ? res.json() : EMPTY))
    .then((raw) => {
      book = readBook(raw);
      return book;
    })
    .catch(() => EMPTY);
  return loading;
}

/** The creatives as last loaded (empty until then). */
export function ads() {
  return book;
}

/** Whose turn it is among `n`, at `now` (ms). */
export const turnOf = (n: number, now: number) =>
  Math.floor(now / (TURN * 1000)) % n;

/** What hangs in a placement at `now` (ms), if anything is booked. */
export function onAir(id: string, now = Date.now(), from = book) {
  const booked = (from.slots[id] ?? [])
    .filter((c) => now >= c.from && now < c.until)
    .slice(0, BRANDS);
  return booked.length ? booked[turnOf(booked.length, now)] : null;
}
