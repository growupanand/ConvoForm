/**
 * transitions.dev motion tokens mirrored for motion/react props.
 * Keep in sync with the CSS custom properties in
 * apps/web/src/styles/transitions.css.
 *
 * These stay for existing motion/react call sites and the CSS-first recipes.
 * New motion/react enters/exits use the spring tier tokens in lib/springs.ts.
 */
export const DURATION = {
  /** per-item stagger offset */
  stagger: 0.04,
  /** tooltip/path delay, shake segment, large stagger */
  micro: 0.08,
  /** modal/dropdown close, text swap, tooltip appear */
  quick: 0.15,
  /** icon swap, dropdown/modal open, tabs sliding, page slide */
  fast: 0.25,
  /** panel close, toast close */
  medium: 0.35,
  /** panel open, skeleton content reveal, input clear */
  slow: 0.4,
  /** emphasis moments, badge appear, text reveal, success check */
  verySlow: 0.5,
} as const;

export const EASE = {
  smoothOut: [0.22, 1, 0.36, 1] as [number, number, number, number],
  inOut: "easeInOut" as const,
  easeOut: "easeOut" as const,
  bounce: [0.34, 1.36, 0.64, 1] as [number, number, number, number],
} as const;

export const DISTANCE = {
  micro: 4,
  small: 6,
  base: 8,
  medium: 12,
  large: 30,
} as const;

export const SCALE = {
  large: 0.96,
  medium: 0.97,
  small: 0.98,
  tiny: 0.99,
} as const;

export const BLUR = {
  small: 2,
  medium: 3,
  large: 8,
} as const;
