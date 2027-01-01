type DaySpan = { from: string; to: string };

/** The days are calendar days already, so they must not shift again. */
function format(day: string, options: Intl.DateTimeFormatOptions) {
  return new Date(day).toLocaleDateString("en-US", {
    ...options,
    timeZone: "UTC",
  });
}

export function formatDay(day: string) {
  return format(day, { month: "short", day: "numeric" });
}

export function formatDayWithYear(day: string) {
  return format(day, { month: "short", day: "numeric", year: "numeric" });
}

export function formatMonth(day: string) {
  return format(day, { month: "short", year: "numeric" });
}

/** One day, or the first and last day of a longer time. */
export function formatDaySpan({ from, to }: DaySpan) {
  return from === to
    ? formatDay(from)
    : `${formatDay(from)} – ${formatDay(to)}`;
}
