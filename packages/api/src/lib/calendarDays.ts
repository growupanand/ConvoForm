const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Numbers calendar days in a time zone, so they can be compared and
 * subtracted. `timeZone` is an IANA name.
 */
export function createDayCounter(timeZone: string) {
  const format = createDayFormat(timeZone);

  return (date: Date) => {
    const parts = Object.fromEntries(
      format.formatToParts(date).map(({ type, value }) => [type, value]),
    );
    return toDayNumber(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
    );
  };
}

function createDayFormat(timeZone: string) {
  const options = {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  } as const;
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone });
  } catch {
    // A browser can know a time zone that this server does not.
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
  }
}

/** `month` starts at 0, like in `Date`. */
function toDayNumber(year: number, month: number, day: number) {
  return Date.UTC(year, month, day) / DAY_MS;
}

export function toDayString(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Counted back from the last day, so only the oldest span can be shorter. */
export function getDaySpans(first: number, last: number, size: number) {
  const spans: { first: number; last: number }[] = [];
  for (let end = last; end >= first; end -= size) {
    spans.push({ first: Math.max(first, end - size + 1), last: end });
  }
  return spans.reverse();
}
