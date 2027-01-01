import type { BarShapeProps } from "recharts";

const RADIUS = 4;
const GAP = 2;

type Props = Pick<
  BarShapeProps,
  "x" | "y" | "width" | "height" | "fill" | "fillOpacity"
> & {
  isTop: boolean;
  isBottom: boolean;
};

/**
 * One part of a stacked bar. Recharts rounds every part, but only the top one
 * should be round, and a small gap keeps neighbors apart.
 */
export function StackedBarSegment({
  x,
  y,
  width,
  height,
  fill,
  fillOpacity,
  isTop,
  isBottom,
}: Props) {
  if (!(height > 0)) return null;
  const bottom = y + height - (isBottom ? 0 : Math.min(GAP, height / 2));
  const right = x + width;
  const radius = isTop ? Math.min(RADIUS, width / 2, bottom - y) : 0;

  return (
    <path
      fill={fill}
      fillOpacity={fillOpacity}
      d={`M${x},${bottom}V${y + radius}Q${x},${y} ${x + radius},${y}H${right - radius}Q${right},${y} ${right},${y + radius}V${bottom}Z`}
    />
  );
}
