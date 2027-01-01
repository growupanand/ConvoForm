import type { AnalyticsRange, TimelineDay } from "@convoform/api";

import { formatDayWithYear } from "@/components/charts/chartDates";
import { pluralize } from "./analytics.utils";

export const RANGE_LABELS: Record<AnalyticsRange, string> = {
  "30d": "30 days",
  "90d": "90 days",
  "12m": "12 months",
  all: "All time",
};

/** Ignores a period that a person mistyped in the address. */
export function parseRange(value: string | null): AnalyticsRange {
  return value !== null && Object.hasOwn(RANGE_LABELS, value)
    ? (value as AnalyticsRange)
    : "all";
}

/** "v3", or "v3–v5" for several versions on the same day. */
export function formatVersions(versions: number[]) {
  const first = Math.min(...versions);
  const last = Math.max(...versions);
  return first === last ? `v${first}` : `v${first}–v${last}`;
}

/** Width of a label such as "v12", with some space to the next one. */
const VERSION_LABEL_WIDTH = 32;

/**
 * Names the latest version of a day, for as many days as fit. Newer versions
 * matter more, so they get their place first.
 */
export function pickVersionLabels(
  days: Pick<TimelineDay, "day" | "publishedVersions">[],
  width: number,
): Map<string, string> {
  const labels = new Map<string, string>();
  const dayWidth = width / Math.max(1, days.length - 1);
  let nextLabelAt = Number.POSITIVE_INFINITY;

  for (let index = days.length - 1; index >= 0; index -= 1) {
    const { day, publishedVersions } = days[index] ?? {};
    const position = index * dayWidth;
    if (!day || !publishedVersions || publishedVersions.length === 0) continue;
    if (nextLabelAt - position < VERSION_LABEL_WIDTH) continue;
    labels.set(day, `v${Math.max(...publishedVersions)}`);
    nextLabelAt = position;
  }

  return labels;
}

/** The day with the most responses, and the latest one of several. */
export function describeBusiestDay(
  days: Pick<TimelineDay, "day" | "respondentCount">[],
) {
  const busiest = days.reduce<(typeof days)[number] | undefined>(
    (best, day) =>
      day.respondentCount > 0 &&
      day.respondentCount >= (best?.respondentCount ?? 0)
        ? day
        : best,
    undefined,
  );

  return busiest
    ? `Busiest day: ${formatDayWithYear(busiest.day)}, with ${pluralize(busiest.respondentCount, "response")}.`
    : "No responses in this period.";
}
