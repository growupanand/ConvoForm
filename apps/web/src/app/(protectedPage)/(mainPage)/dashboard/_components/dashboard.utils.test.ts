import { describe, expect, it } from "bun:test";
import {
  describeBefore,
  formatBucket,
  getFinishRate,
  getFormLabels,
} from "./dashboard.utils";

describe("dashboard utils", () => {
  it("has no finish rate without responses", () => {
    expect(getFinishRate({ startedCount: 0, finishedCount: 0 })).toBeNull();
    expect(getFinishRate({ startedCount: 26, finishedCount: 9 })).toBe(35);
  });

  it("describes the earlier period", () => {
    expect(describeBefore("46%", 30)).toBe("46% in the 30 days before");
    expect(describeBefore(null, 90)).toBe("No earlier responses");
  });

  it("names one day or a span of days", () => {
    expect(formatBucket({ from: "2026-12-12", to: "2026-12-12" })).toBe(
      "Dec 12",
    );
    expect(formatBucket({ from: "2026-12-26", to: "2027-01-01" })).toBe(
      "Dec 26 – Jan 1",
    );
  });

  it("adds a date only to form names that repeat", () => {
    const labels = getFormLabels(
      [
        { id: "a", name: "RSVP", createdAt: new Date(2026, 11, 12, 9) },
        { id: "b", name: "New form", createdAt: new Date(2026, 11, 12, 9) },
        { id: "c", name: "New form", createdAt: new Date(2025, 6, 27, 9) },
      ],
      new Date(2026, 11, 31),
    );

    expect([...labels.values()]).toEqual([
      "RSVP",
      "New form (Dec 12)",
      "New form (Jul 27, 2025)",
    ]);
  });

  it("adds the time to forms with the same name and date", () => {
    const labels = getFormLabels(
      [
        { id: "a", name: "New form", createdAt: new Date(2026, 11, 12, 9, 5) },
        { id: "b", name: "New form", createdAt: new Date(2026, 11, 12, 14) },
        { id: "c", name: "New form", createdAt: new Date(2026, 11, 20, 9) },
      ],
      new Date(2026, 11, 31),
    );

    expect(new Set(labels.values()).size).toBe(3);
    expect(labels.get("a")).toMatch(/^New form \(Dec 12.* 9:05\sAM\)$/);
    expect(labels.get("c")).toBe("New form (Dec 20)");
  });
});
