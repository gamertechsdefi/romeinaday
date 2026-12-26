/** The home-screen icons, from Xeus's portrait: node scripts/build-icons.mjs */
import sharp from "sharp";

const FACE = "src/city/xeus/portrait.webp";
// He fills the middle 74%, inside the circle Android may cut a maskable icon to.
const icon = async (size, to) => {
  const face = Math.round(size * 0.74);
  const r = face / 2;
  const round = Buffer.from(
    `<svg width="${face}" height="${face}"><circle cx="${r}" cy="${r}" r="${r}"/></svg>`,
  );
  const input = await sharp(FACE)
    .resize(face, face)
    .composite([{ input: round, blend: "dest-in" }])
    .png()
    .toBuffer();
  await sharp({
    create: { width: size, height: size, channels: 3, background: "#8a3a1e" },
  })
    .composite([{ input }])
    .png({ palette: true })
    .toFile(to);
};
await icon(192, "public/icons/192.png");
await icon(512, "public/icons/512.png");
await icon(180, "src/app/apple-icon.png");
