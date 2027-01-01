import { describe, expect, it } from "bun:test";
import {
  describeBusiestDay,
  formatVersions,
  parseRange,
  pickVersionLabels,
} from "./timeline.utils";

describe("timeline utils", () => {
  it("reads the period from the address and ignores unknown ones", () => {
    expect(parseRange("30d")).toBe("30d");
    for (const value of [null, "", "7d", "toString"]) {
      expect(parseRange(value)).toBe("all");
    }
  });

  it("joins several versions", () => {
    expect(formatVersions([3])).toBe("v3");
    expect(formatVersions([3, 4, 5])).toBe("v3–v5");
  });

  it("names the newest versions first and only as many as fit", () => {
    const days = [[1, 2, 3], [4, 5], [], [6]].map(
      (publishedVersions, index) => ({
        day: `2026-12-0${index + 1}`,
        publishedVersions,
      }),
    );

    expect([...pickVersionLabels(days, 300)]).toEqual([
      ["2026-12-04", "v6"],
      ["2026-12-02", "v5"],
      ["2026-12-01", "v3"],
    ]);
    expect([...pickVersionLabels(days, 60).values()]).toEqual(["v6", "v5"]);
    expect([...pickVersionLabels(days, 30).values()]).toEqual(["v6"]);
  });

  it("names the latest of the busiest days", () => {
    expect(
      describeBusiestDay([
        { day: "2026-12-11", respondentCount: 9 },
        { day: "2026-12-12", respondentCount: 9 },
        { day: "2026-12-13", respondentCount: 1 },
      ]),
    ).toBe("Busiest day: Dec 12, 2026, with 9 responses.");
    expect(
      describeBusiestDay([{ day: "2026-12-12", respondentCount: 1 }]),
    ).toBe("Busiest day: Dec 12, 2026, with 1 response.");
  });

  it("says so when there are no responses", () => {
    expect(
      describeBusiestDay([{ day: "2026-12-12", respondentCount: 0 }]),
    ).toBe("No responses in this period.");
  });
});
