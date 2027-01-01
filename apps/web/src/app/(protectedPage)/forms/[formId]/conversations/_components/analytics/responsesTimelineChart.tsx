"use client";

import type { TimelineDay } from "@convoform/api";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Brush,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { CHART_COLORS } from "@/components/charts/chartColors";
import {
  formatDay,
  formatDayWithYear,
  formatMonth,
} from "@/components/charts/chartDates";
import { ChartTooltip } from "@/components/charts/chartTooltip";
import { formatVersions } from "./timeline.utils";
import { VersionMarks } from "./versionMarks";

const TICK = { fill: CHART_COLORS.axis };
/** From here on the axis names months, because days would lack their year. */
const LONG_PERIOD_DAYS = 200;

/** How many people started on each day, and how many of them finished. */
export function ResponsesTimelineChart({ days }: { days: TimelineDay[] }) {
  const [visible, setVisible] = useState({ start: 0, end: days.length - 1 });
  const isLong = visible.end - visible.start >= LONG_PERIOD_DAYS;
  const strokeWidth = isLong ? 1 : 2;

  return (
    <div className="h-full text-xs">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={days}
          margin={{ top: 22, right: 20, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="day"
            tickFormatter={isLong ? formatMonth : formatDay}
            tick={TICK}
            tickLine={false}
            tickMargin={8}
            minTickGap={36}
            axisLine={{ stroke: CHART_COLORS.grid }}
          />
          <YAxis
            allowDecimals={false}
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <VersionMarks
            visibleDays={days.slice(visible.start, visible.end + 1)}
          />
          <Tooltip
            content={({ active, payload }) => {
              const day = payload?.[0]?.payload as TimelineDay | undefined;
              return active && day ? (
                <ChartTooltip
                  title={`${formatDayWithYear(day.day)}: ${day.respondentCount} started`}
                  rows={day.respondentCount > 0 ? getTooltipRows(day) : []}
                />
              ) : null;
            }}
            cursor={{ stroke: CHART_COLORS.axis }}
            isAnimationActive={false}
          />
          <Area
            dataKey="finishedCount"
            stackId="responses"
            type="linear"
            stroke={CHART_COLORS.finished}
            strokeWidth={strokeWidth}
            fill={CHART_COLORS.finished}
            fillOpacity={0.3}
            isAnimationActive={false}
          />
          <Area
            dataKey={getUnfinishedCount}
            name="unfinishedCount"
            stackId="responses"
            type="linear"
            stroke={CHART_COLORS.didNotFinish}
            strokeWidth={strokeWidth}
            fill={CHART_COLORS.didNotFinish}
            fillOpacity={0.3}
            isAnimationActive={false}
          />
          {/* Over years there are more days than pixels, so zooming in is the
              only way to reach every date. */}
          <Brush
            dataKey="day"
            height={26}
            travellerWidth={10}
            tickFormatter={formatDayWithYear}
            stroke={CHART_COLORS.axis}
            fill="hsl(var(--muted))"
            ariaLabel="Zoom into a part of the period"
            onChange={({ startIndex, endIndex }) =>
              setVisible({
                start: startIndex ?? 0,
                end: endIndex ?? days.length - 1,
              })
            }
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function getUnfinishedCount(day: TimelineDay) {
  return day.respondentCount - day.finishedCount;
}

function getTooltipRows(day: TimelineDay) {
  return [
    {
      label: "Finished",
      value: day.finishedCount,
      color: CHART_COLORS.finished,
    },
    {
      label: "Did not finish",
      value: getUnfinishedCount(day),
      color: CHART_COLORS.didNotFinish,
    },
    { label: "Left without answering", value: day.leftWithoutAnswerCount },
    ...(day.publishedVersions.length > 0
      ? [{ label: "Published", value: formatVersions(day.publishedVersions) }]
      : []),
  ];
}
