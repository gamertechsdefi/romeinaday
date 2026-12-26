/** What the arenas' boards show with nothing booked: painted notices for the
 * city's own sights, 8:1. */
import { canvasTexture } from "./boards";

const poster =
  (title: string, line: string, ground: string, ink: string) => () =>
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
    });

export const POSTERS = {
  circus: poster(
    "CIRCUS MAXIMUS",
    "Chariot races all day",
    "#8e2f24",
    "#f6e6c4",
  ),
  colosseum: poster(
    "THE COLOSSEUM",
    "Gladiators all day",
    "#8e2f24",
    "#f6e6c4",
  ),
  baths: poster(
    "BATHS OF CARACALLA",
    "Cold, warm and hot",
    "#efe3c8",
    "#8e2f24",
  ),
  swim: poster("SWIM THE TIBER", "Across and back", "#2f5566", "#f3ead6"),
  balloon: poster(
    "SEE ROME BY BALLOON",
    "From beside the museum",
    "#d9a441",
    "#3b2418",
  ),
};
