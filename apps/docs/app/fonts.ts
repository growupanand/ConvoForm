import localFont from "next/font/local";

// Self-hosted, like in apps/web, so builds never depend on Google Fonts.
export const bricolageGrotesque = localFont({
  src: "./fonts/bricolage-grotesque-latin.woff2",
  display: "swap",
  variable: "--font-bricolage",
  weight: "600 700",
});

export const jetBrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  display: "swap",
  variable: "--font-jetbrains-mono",
  weight: "400 500",
  preload: false,
});
