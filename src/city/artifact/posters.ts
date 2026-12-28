/** What the city's boards show with nothing booked: painted notices for its
 * own sights, 8:1 in the arenas and 16:9 in the streets. */
import { canvasTexture } from "./boards";

const RED = ["#8e2f24", "#f6e6c4"] as const;
const SIGHTS = {
  circus: ["CIRCUS MAXIMUS", "Chariot races all day", ...RED],
  colosseum: ["THE COLOSSEUM", "Gladiators all day", ...RED],
  baths: ["BATHS OF CARACALLA", "Cold, warm and hot", "#efe3c8", "#8e2f24"],
  swim: ["SWIM THE TIBER", "Across and back", "#2f5566", "#f3ead6"],
  balloon: [
    "SEE ROME BY BALLOON",
    "From beside the museum",
    "#d9a441",
    "#3b2418",
  ],
  ludus: ["GLADIATOR SCHOOL", "Beside the Colosseum", "#3f4a2f", "#f3ead6"],
  pantheon: ["THE PANTHEON", "Temple of all the gods", "#e6dcc6", "#2f5566"],
  markets: ["THE MARKETS", "Buy here, sell there", "#7a3b52", "#f6e6c4"],
} as const;
export type Sight = keyof typeof SIGHTS;

const each = <T>(make: (of: (typeof SIGHTS)[Sight]) => T) =>
  Object.fromEntries(
    Object.entries(SIGHTS).map(([id, of]) => [id, make(of)]),
  ) as Record<Sight, T>;

/** 8:1. */
export const POSTERS = each(
  ([title, line, ground, ink]) =>
    () =>
      canvasTexture(2048, 256, (g) => {
        g.fillStyle = ground;
        g.fillRect(0, 0, 2048, 256);
        g.strokeStyle = ink;
        g.lineWidth = 6;
        g.strokeRect(16, 16, 2016, 224);
        g.textAlign = "center";
        g.fillStyle = ink;
        g.font = "600 128px Georgia, serif";
        g.fillText(title, 1024, 146, 1900);
        g.font = "italic 56px Georgia, serif";
        g.fillText(line, 1024, 212, 1900);
      }),
);

/** 16:9. */
export const WIDE_POSTERS = each(
  ([title, line, ground, ink]) =>
    () =>
      canvasTexture(1024, 576, (g) => {
        g.fillStyle = ground;
        g.fillRect(0, 0, 1024, 576);
        g.strokeStyle = ink;
        g.lineWidth = 8;
        g.strokeRect(22, 22, 980, 532);
        // A key pattern along the top and the bottom.
        g.lineWidth = 6;
        for (const y of [58, 482])
          for (let x = 52; x < 960; x += 46) {
            g.beginPath();
            g.moveTo(x, y + 36);
            g.lineTo(x, y);
            g.lineTo(x + 34, y);
            g.lineTo(x + 34, y + 26);
            g.lineTo(x + 14, y + 26);
            g.lineTo(x + 14, y + 13);
            g.stroke();
          }
        g.textAlign = "center";
        g.fillStyle = ink;
        g.font = "600 116px Georgia, serif";
        // The longer names on two lines.
        const cut = title.length > 16 ? title.lastIndexOf(" ") : -1;
        const rows =
          cut > 0 ? [title.slice(0, cut), title.slice(cut + 1)] : [title];
        rows.forEach((row, i) => {
          g.fillText(row, 512, (rows.length > 1 ? 218 : 280) + i * 116, 900);
        });
        g.font = "italic 60px Georgia, serif";
        g.fillText(line, 512, rows.length > 1 ? 430 : 390, 900);
      }),
);
