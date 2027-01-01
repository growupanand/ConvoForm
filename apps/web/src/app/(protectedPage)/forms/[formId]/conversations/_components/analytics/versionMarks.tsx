import type { TimelineDay } from "@convoform/api";
import { ReferenceLine, usePlotArea } from "recharts";

import { CHART_COLORS } from "@/components/charts/chartColors";
import { pickVersionLabels } from "./timeline.utils";

/**
 * A line on each day with a new version. Only as many of them are named as fit
 * side by side; the tooltip has all versions of a day.
 */
export function VersionMarks({ visibleDays }: { visibleDays: TimelineDay[] }) {
  const plotArea = usePlotArea();
  const labels = pickVersionLabels(visibleDays, plotArea?.width ?? 0);

  return visibleDays
    .filter(({ publishedVersions }) => publishedVersions.length > 0)
    .map(({ day }) => (
      <ReferenceLine
        key={day}
        x={day}
        stroke={CHART_COLORS.axis}
        strokeDasharray="6 4"
        label={{
          value: labels.get(day) ?? "",
          position: "top",
          fill: CHART_COLORS.axis,
        }}
      />
    ));
}
