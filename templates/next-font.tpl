// Created by create-claude-app for decision ds.typography=next-font. See DECISIONS.md.
// The one typeface, self-hosted by next/font (no layout shift, no render-blocking request). Put
// `sans.variable` on <html> in app/layout.tsx; app/globals.css reads --font-sans. Change the
// family here only. No <link> to a font CDN, no @import of fonts in CSS.
import { Inter } from "next/font/google";

export const sans = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});
