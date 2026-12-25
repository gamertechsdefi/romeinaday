/**
 * What the ad placements are drawn with, in the museum and on New Street:
 * boards, the placeholder of an unbooked one, and the booked pictures.
 */
import {
  CanvasTexture,
  LinearFilter,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from "three";
import { loadAds } from "./ads";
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
  t.minFilter = LinearFilter;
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

/** The booked creatives in place of the placeholders, as their images load.
 * Returns how to stop waiting for them. */
export function hangAds(
  boards: Map<string, MeshBasicMaterial>,
  textures: Texture[],
) {
  let cancelled = false;
  const loader = new TextureLoader();
  loadAds().then((book) => {
    if (cancelled) return;
    for (const [id, c] of Object.entries(book.slots)) {
      const mat = boards.get(id);
      if (!mat) continue;
      loader.load(c.image, (tex) => {
        if (cancelled) return tex.dispose();
        tex.colorSpace = SRGBColorSpace;
        tex.anisotropy = 4;
        textures.push(tex);
        mat.map = tex;
        mat.needsUpdate = true;
      });
    }
  });
  return () => {
    cancelled = true;
  };
}
