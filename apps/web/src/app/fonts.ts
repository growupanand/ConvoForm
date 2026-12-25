import localFont from "next/font/local";

/**
 * Fonts are self-hosted so production builds never depend on Google Fonts.
 *
 * Google Fonts occasionally returns extensionless `/l/font?kit=...&skey=...`
 * URLs, which Turbopack mis-parses as multiple query entries and fails the
 * build with `next/font/google queries have exactly one entry`
 * (vercel/next.js#99114). Vendoring the latin woff2 files avoids that flake.
 */
export const bricolageGrotesque = localFont({
  src: "./fonts/bricolage-grotesque-latin.woff2",
  display: "swap",
  variable: "--font-bricolage",
  weight: "600 700",
  adjustFontFallback: false,
  fallback: ["Bricolage Grotesque Fallback"],
});

/**
 * Display face for the public site. Variable in weight and width, and drawn by
 * an Indian foundry with a matching Devanagari, so it suits a product that
 * asks questions in English and Hindi.
 */
export const anekLatin = localFont({
  src: "./fonts/anek-latin.woff2",
  display: "swap",
  variable: "--font-anek",
  weight: "400 800",
  declarations: [{ prop: "font-stretch", value: "80% 100%" }],
  adjustFontFallback: "Arial",
});

export const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  display: "swap",
  variable: "--font-inter",
  weight: "400 700",
  preload: false,
  adjustFontFallback: false,
  fallback: ["Inter Fallback"],
});

export const jetBrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  display: "swap",
  variable: "--font-jetbrains-mono",
  weight: "400 500",
  preload: false,
  adjustFontFallback: false,
  fallback: ["JetBrains Mono Fallback"],
});

/**
 * Devanagari subset for Hindi forms. `preload: false` keeps English-only forms
 * from downloading it; the browser only fetches a face when a glyph needs it.
 */
export const notoSansDevanagari = localFont({
  src: "./fonts/noto-sans-devanagari.woff2",
  display: "swap",
  variable: "--font-noto-devanagari",
  weight: "400 700",
  preload: false,
  adjustFontFallback: false,
});
