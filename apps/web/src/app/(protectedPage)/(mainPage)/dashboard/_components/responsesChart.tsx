"use client";

import type { DashboardBucket } from "@convoform/api";
import {
  Bar,
  BarChart,
  type BarShapeProps,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { CHART_COLORS } from "@/components/charts/chartColors";
import { ChartTooltip } from "@/components/charts/chartTooltip";
import { formatBucket, formatDay } from "./dashboard.utils";

export const OTHER_FORMS = "other";

export type FormSeries = { key: string; label: string; color: string };

type Point = {
  label: string;
  title: string;
  started: number;
  counts: Record<string, number>;
};

type Props = {
  buckets: DashboardBucket[];
  /** From the bottom of a bar to its top. */
  series: FormSeries[];
  highlightedKey: string | null;
};

/** One bar per day or per week, split by form. */
export function ResponsesChart({ buckets, series, highlightedKey }: Props) {
  const points = buckets.map(toPoint);

  return (
    <div className="h-full text-xs">
      <p className="sr-only">
        {points
          .filter(({ started }) => started > 0)
          .map((point) => `${point.title}: ${describe(point, series)}.`)
          .join(" ")}
      </p>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={points}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
          barCategoryGap={2}
        >
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="label"
            tick={{ fill: CHART_COLORS.axis }}
            tickLine={false}
            tickMargin={8}
            minTickGap={36}
            axisLine={{ stroke: CHART_COLORS.grid }}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: CHART_COLORS.axis }}
            tickLine={false}
            axisLine={false}
            width={32}
          />
          <Tooltip
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined;
              if (!active || !point) return null;
              return (
                <ChartTooltip
                  title={`${point.title}: ${point.started} started`}
                  rows={series
                    .filter(({ key }) => point.counts[key])
                    .map(({ key, label, color }) => ({
                      label,
                      color,
                      value: point.counts[key] ?? 0,
                    }))}
                />
              );
            }}
            cursor={{ fill: CHART_COLORS.hover, stroke: "none" }}
            isAnimationActive={false}
          />
          {series.map(({ key, color }, index) => (
            <Bar
              key={key}
              // A function, because a form id could contain a dot.
              dataKey={(point: Point) => point.counts[key] ?? 0}
              name={key}
              stackId="responses"
              maxBarSize={24}
              fill={color}
              fillOpacity={
                highlightedKey === null || highlightedKey === key ? 1 : 0.15
              }
              shape={(bar: BarShapeProps) => {
                const { counts } = bar.payload as Point;
                const has = (other: FormSeries) => Boolean(counts[other.key]);
                return (
                  <Segment
                    {...bar}
                    isTop={!series.slice(index + 1).some(has)}
                    isBottom={!series.slice(0, index).some(has)}
                  />
                );
              }}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function toPoint(bucket: DashboardBucket): Point {
  const named = Object.values(bucket.startedByForm).reduce(
    (sum, count) => sum + count,
    0,
  );

  return {
    label: formatDay(bucket.from),
    title: formatBucket(bucket),
    started: bucket.startedCount,
    counts: {
      ...bucket.startedByForm,
      [OTHER_FORMS]: bucket.startedCount - named,
    },
  };
}

function describe({ counts }: Point, series: FormSeries[]) {
  return series
    .filter(({ key }) => counts[key])
    .map(({ key, label }) => `${label} ${counts[key]}`)
    .join(", ");
}

const RADIUS = 4;
const GAP = 2;

/** Recharts rounds every part of a stack. Only the top one should be round. */
function Segment({
  x,
  y,
  width,
  height,
  fill,
  fillOpacity,
  isTop,
  isBottom,
}: BarShapeProps & { isTop: boolean; isBottom: boolean }) {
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
