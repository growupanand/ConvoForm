// Variable-font weight tokens for `fontVariationSettings` (Geist labels and
// Inter body text). Text uses 3: `normal` for text, `semibold` for headings
// and selected items, `bold` for the display style only.
//
// Each weight is paired with an optical-size (`opsz`) value so that animating
// between weights keeps the text's advance width nearly constant: a heavier
// `wght` widens the text, and a tighter (higher) `opsz` pulls it back. The
// vendored font subsets declare only the `wght` axis, so `opsz` is a no-op
// here; the ghost span still reserves the semibold width and prevents reflow.
export const fontWeights = {
  normal: "'wght' 400, 'opsz' 14",
  semibold: "'wght' 550, 'opsz' 18",
  bold: "'wght' 700, 'opsz' 25",
} as const;
