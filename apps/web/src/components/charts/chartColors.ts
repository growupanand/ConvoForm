/** Shared colors for Recharts, which needs values instead of class names. */
export const CHART_COLORS = {
  axis: "hsl(var(--muted-foreground))",
  grid: "hsl(var(--border))",
  hover: "hsl(var(--emphasis) / 0.6)",
  /** The same colors as in the other sections of form analytics. */
  finished: "#2563eb",
  didNotFinish: "#f47230",
  /** Everything that has no color of its own. */
  other: "#b3b3b3",
} as const;

/**
 * For telling things apart, in this order. Neighbors stay distinct for people
 * with color blindness, so don't reorder them or add one in between.
 */
export const SERIES_COLORS = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
] as const;
