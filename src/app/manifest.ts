import type { MetadataRoute } from "next";
import { GAME } from "@/city/names";

/** Put on a phone's home screen, the city opens without the browser's bars. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: GAME,
    short_name: GAME,
    description: "Walk, work and race in the Rome of AD 320, in 3D.",
    start_url: "/",
    display: "standalone",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: "#f3e9d2",
    theme_color: "#e8d9b5",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
