import type { Metadata, Viewport } from "next";
import { Cinzel, Geist } from "next/font/google";
import { GAME } from "@/city/names";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["500", "700"],
});

export const metadata: Metadata = {
  title: GAME,
  description:
    "Rome wasn't built in a day. Walk it in one: the city of AD 320 in 3D, with its Forum, its Colosseum and 25,000 people.",
  // Opened from an iPhone's home screen, without the browser around it.
  appleWebApp: {
    capable: true,
    title: GAME,
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#e8d9b5",
  // Under the notch and to the edges: Overlay.tsx keeps clear of them.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${cinzel.variable} antialiased`}
    >
      <body>{children}</body>
    </html>
  );
}
