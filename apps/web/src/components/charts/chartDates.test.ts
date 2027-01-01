import { describe, expect, it } from "bun:test";
import { formatDaySpan, formatDayWithYear, formatMonth } from "./chartDates";

describe("chart dates", () => {
  it("names one day or a span of days", () => {
    expect(formatDaySpan({ from: "2026-12-12", to: "2026-12-12" })).toBe(
      "Dec 12",
    );
    expect(formatDaySpan({ from: "2026-12-26", to: "2027-01-01" })).toBe(
      "Dec 26 – Jan 1",
    );
  });

  it("adds the year where a date needs it", () => {
    expect(formatDayWithYear("2026-12-12")).toBe("Dec 12, 2026");
    expect(formatMonth("2026-12-12")).toBe("Dec 2026");
  });
});
