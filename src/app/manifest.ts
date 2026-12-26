import type { MetadataRoute } from "next";

/** Put on a phone's home screen, the city opens without the browser's bars. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Roma · Urbs Aeterna",
    short_name: "Roma",
    description: "Walk the city of Rome as it stood in AD 320, in 3D.",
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
