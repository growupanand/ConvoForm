"use client";

import type { TimelineDay } from "@convoform/api";
import { Card, Skeleton } from "@convoform/ui";
import dynamic from "next/dynamic";

import { CHART_COLORS } from "@/components/charts/chartColors";
import { ChartSwatch } from "@/components/charts/chartTooltip";
import { AnalyticsSection } from "./analyticsSection";
import { describeBusiestDay } from "./timeline.utils";

/** Recharts is large, so it loads only for forms that have this chart. */
const ResponsesTimelineChart = dynamic(
  () =>
    import("./responsesTimelineChart").then(
      (module) => module.ResponsesTimelineChart,
    ),
  { ssr: false, loading: () => <Skeleton className="h-full" /> },
);

export function ResponsesOverTime({ days }: { days: TimelineDay[] }) {
  return (
    <AnalyticsSection
      title="Responses over time"
      description={describeBusiestDay(days)}
      aside={
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <li className="flex items-center gap-2">
            <ChartSwatch color={CHART_COLORS.finished} />
            Finished
          </li>
          <li className="flex items-center gap-2">
            <ChartSwatch color={CHART_COLORS.didNotFinish} />
            Did not finish
          </li>
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 border-muted-foreground border-l-2 border-dashed"
            />
            New version published
          </li>
        </ul>
      }
    >
      <Card noShadow className="p-4 sm:px-5">
        <div className="h-80">
          <ResponsesTimelineChart
            // Shows the whole period again when another one is chosen.
            key={`${days[0]?.day}-${days.length}`}
            days={days}
          />
        </div>
      </Card>
    </AnalyticsSection>
  );
}
