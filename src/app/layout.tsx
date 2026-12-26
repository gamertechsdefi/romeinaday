import type { Metadata, Viewport } from "next";
import { Cinzel, Geist } from "next/font/google";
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
  title: "Roma · Urbs Aeterna",
  description:
    "Rome wasn't built in a day. Explore the city as it stood around AD 320: the seven hills, the Tiber, the Forum and the Colosseum, in 3D.",
  // Opened from an iPhone's home screen, without the browser around it.
  appleWebApp: {
    capable: true,
    title: "Roma",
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
