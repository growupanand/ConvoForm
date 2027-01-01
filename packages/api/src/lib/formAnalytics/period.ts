import { createDayCounter } from "../calendarDays";
import type { AnalyticsPeriod, AnalyticsRange } from "./types";

type DatedRow = { createdAt: Date };

/** First day of a range, or null when every day counts. */
function getFirstDay(range: AnalyticsRange, today: number): number | null {
  switch (range) {
    case "30d":
      return today - 29;
    case "90d":
      return today - 89;
    case "12m":
      return today - 364;
    case "all":
      return null;
  }
}

/** Turns a range into days of the viewer's calendar. */
export function resolvePeriod(
  { range, timeZone }: AnalyticsPeriod,
  now: number,
) {
  const getDay = createDayCounter(timeZone);
  const today = getDay(new Date(now));
  const firstDay = getFirstDay(range, today);

  return {
    range,
    today,
    firstDay,
    getDay,
    includes: ({ createdAt }: DatedRow) =>
      firstDay === null || getDay(createdAt) >= firstDay,
    /** As many days, right before the first one. */
    includesBefore: ({ createdAt }: DatedRow) => {
      if (firstDay === null) return false;
      const daysBefore = firstDay - getDay(createdAt);
      return daysBefore > 0 && daysBefore <= today - firstDay + 1;
    },
  };
}

export type ResolvedPeriod = ReturnType<typeof resolvePeriod>;
