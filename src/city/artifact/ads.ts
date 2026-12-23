/**
 * What hangs in the museum's ad placements: read at runtime from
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
 *       "alt": "What the picture shows"
 *     }
 *   }
 * }
 *
 * Images must be served from this site (public/ads/) or with CORS allowed,
 * to be drawn in WebGL. Slot ids and sizes are in plan.ts (AD_SLOTS).
 */

export type Creative = {
  image: string;
  href?: string;
  sponsor?: string;
  alt?: string;
};

export type AdBook = {
  contact?: string;
  slots: Record<string, Creative>;
};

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

function read(raw: unknown): AdBook {
  const r = raw as Partial<AdBook> | null;
  const slots: Record<string, Creative> = {};
  if (r?.slots && typeof r.slots === "object") {
    for (const [id, c] of Object.entries(r.slots)) {
      if (!c || typeof c.image !== "string") continue;
      slots[id] = {
        image: c.image,
        href: safeLink(c.href) ?? undefined,
        sponsor:
          typeof c.sponsor === "string" ? c.sponsor.slice(0, 60) : undefined,
        alt: typeof c.alt === "string" ? c.alt.slice(0, 200) : undefined,
      };
    }
  }
  return { contact: safeLink(r?.contact) ?? undefined, slots };
}

/** The booked creatives (fetched once). */
export function loadAds(): Promise<AdBook> {
  loading ??= fetch("/ads/ads.json", { cache: "no-cache" })
    .then((res) => (res.ok ? res.json() : EMPTY))
    .then((raw) => {
      book = read(raw);
      return book;
    })
    .catch(() => EMPTY);
  return loading;
}

/** The creatives as last loaded (empty until then). */
export function ads() {
  return book;
}
