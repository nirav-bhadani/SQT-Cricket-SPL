import { Archivo, Big_Shoulders } from "next/font/google";

/** Body font: Archivo (variable). Self-hosted by next/font, swap + size-adjusted fallback. */
export const fontSans = Archivo({
  subsets: ["latin"],
  variable: "--font-sans-src",
  display: "swap",
});

/** Scoreboard font: Big Shoulders (variable), built for big signage numerals. */
export const fontDisplay = Big_Shoulders({
  subsets: ["latin"],
  variable: "--font-display-src",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Arial Narrow", "Impact", "sans-serif"],
});

export const fontVariables = `${fontSans.variable} ${fontDisplay.variable}`;
