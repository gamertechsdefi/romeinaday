/**
 * What the ad placements are drawn with, wherever they hang in the city:
 * boards, the placeholder of an unbooked one, and the booked pictures.
 */
import {
  CanvasTexture,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from "three";
import { loadAds, onAir, turnOf } from "./ads";
import { AD_SIZES, type AdSize } from "./plan";

export const PLANE = new PlaneGeometry(1, 1);
export const FRAME = new MeshStandardMaterial({
  color: "#3b3128",
  roughness: 0.6,
});

export function canvasTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (g) draw(g);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  // Many are seen from far off: or their letters would glitter.
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

/** An unbooked placement: its size, for whoever would book it. */
export function placeholder(id: string, of: AdSize) {
  const size = AD_SIZES[of];
  const scale = 512 / Math.max(size.px[0], size.px[1]);
  const w = Math.round(size.px[0] * scale);
  const h = Math.round(size.px[1] * scale);
  return canvasTexture(w, h, (g) => {
    g.fillStyle = "#efe6d3";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#b5532c";
    g.lineWidth = 6;
    g.setLineDash([18, 12]);
    g.strokeRect(14, 14, w - 28, h - 28);
    g.setLineDash([]);
    g.textAlign = "center";
    g.fillStyle = "#b5532c";
    const big = Math.round(Math.min(w, h) * 0.16);
    g.font = `600 ${big}px Georgia, serif`;
    g.fillText(size.label, w / 2, h / 2 - big * 0.2);
    g.fillStyle = "#4a3b2c";
    g.font = `${Math.round(big * 0.34)}px Georgia, serif`;
    g.fillText("ADVERTISE HERE", w / 2, h / 2 + big * 0.55);
    g.fillStyle = "#7a6852";
    g.font = `${Math.round(big * 0.26)}px Georgia, serif`;
    g.fillText(`${size.px[0]} × ${size.px[1]} px`, w / 2, h / 2 + big * 1.05);
    g.fillText(id, w / 2, h - 34);
  });
}

/** The small "Ad" a booked picture carries in its corner. */
export const adMark = () =>
  canvasTexture(128, 64, (g) => {
    g.fillStyle = "#2a221b";
    g.fillRect(0, 0, 128, 64);
    g.textAlign = "center";
    g.fillStyle = "#f4ead6";
    g.font = "600 44px Georgia, serif";
    g.fillText("Ad", 64, 48);
  });

/** One placement as drawn: its picture, and what shows only on a paid one. */
export type Board = {
  mat: MeshBasicMaterial;
  mark: { visible: boolean };
  /** With nothing booked: these, taking turns. The first is on from the start. */
  blanks: (() => Texture)[];
};

/** A flat board's mark, in the top right corner of a picture `w` by `h`. */
export function markOn(picture: Mesh, w: number, h: number, tex: Texture) {
  const high = Math.min(w, h) * 0.055;
  const mark = new Mesh(PLANE, new MeshBasicMaterial({ map: tex }));
  mark.scale.set((high * 2) / w, high / h, 1);
  mark.position.set(0.5 - (high * 1.4) / w, 0.5 - (high * 0.9) / h, 0.02);
  mark.visible = false;
  picture.add(mark);
  return mark;
}

/** Seconds a picture takes to darken before the next, and to come up again. */
const FADE = 0.7;
/** The next in turn is fetched this long before it is wanted, ms. */
const SOON = 5000;

/**
 * Keeps the boards showing what is booked: whose turn it is, or the blanks.
 * Call `tick` every frame, only while the boards are near: nothing is
 * fetched until then. Blanks painted before are taken from `painted`, if it is
 * given, and left there for others: whoever made it disposes of them.
 */
export function hangAds(
  boards: Map<string, Board>,
  painted?: Map<() => Texture, Texture>,
) {
  const loader = new TextureLoader();
  /** By picture: null while it is on its way, or if it would not come. */
  const pictures = new Map<string, Texture | null>();
  const drawn = painted ?? new Map<() => Texture, Texture>();
  const shown = new Map<string, { key: unknown; light: number }>();
  let ready = false;
  let asked = false;
  let gone = false;

  const fetched = (url: string) => {
    if (!pictures.has(url)) {
      pictures.set(url, null);
      loader.load(
        url,
        (tex) => {
          if (gone) return tex.dispose();
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = 4;
          pictures.set(url, tex);
        },
        undefined,
        () => console.warn(`ad picture would not load: ${url}`),
      );
    }
    return pictures.get(url) ?? null;
  };
  const blank = (make: () => Texture) => {
    const had = drawn.get(make);
    if (had) return had;
    const tex = make();
    drawn.set(make, tex);
    return tex;
  };
  for (const [id, b] of boards) {
    b.mat.map = blank(b.blanks[0]);
    // It may have been drawn once with no picture at all.
    b.mat.needsUpdate = true;
    shown.set(id, { key: b.blanks[0], light: 1 });
  }

  return {
    tick(dt: number) {
      if (!asked) {
        asked = true;
        loadAds().then(() => {
          ready = true;
        });
      }
      if (!ready) return;
      const now = Date.now();
      for (const [id, b] of boards) {
        const is = shown.get(id);
        if (!is) continue;
        const next = onAir(id, now + SOON);
        if (next) fetched(next.image);
        const ad = onAir(id, now);
        const paid = ad && fetched(ad.image);
        const make = b.blanks[turnOf(b.blanks.length, now)];
        // While a picture is on its way, what hung there stays.
        const wait = ad && !paid && b.mark.visible;
        const key = wait ? is.key : paid ? ad.image : make;
        const step = dt / FADE;
        if (key === is.key) is.light = Math.min(1, is.light + step);
        else {
          is.light -= step;
          if (is.light <= 0) {
            is.light = 0;
            is.key = key;
            b.mat.map = paid || blank(make);
            b.mark.visible = !!paid;
          }
        }
        b.mat.color.setScalar(0.12 + 0.88 * is.light);
      }
    },
    dispose() {
      gone = true;
      for (const t of pictures.values()) t?.dispose();
      if (!painted) for (const t of drawn.values()) t.dispose();
    },
  };
}
