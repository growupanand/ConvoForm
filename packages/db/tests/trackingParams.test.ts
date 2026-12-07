import { describe, expect, it } from "bun:test";

import {
  MAX_TRACKING_PARAM_VALUE_LENGTH,
  respondentMetadataSchema,
  sanitizeTrackingParams,
} from "../src/schema";
import {
  hiddenFieldsSchema,
  normalizeHiddenFieldName,
} from "../src/schema/forms/hiddenFields";

describe("sanitizeTrackingParams", () => {
  it("keeps declared params and drops undeclared ones", () => {
    const result = sanitizeTrackingParams(["advisor_code"], {
      advisor_code: "RAVI01",
      bogus: "1",
    });

    expect(result).toEqual({ advisor_code: "RAVI01" });
  });

  it("trims values and caps their length", () => {
    const result = sanitizeTrackingParams(["advisor_code"], {
      advisor_code: `  ${"x".repeat(MAX_TRACKING_PARAM_VALUE_LENGTH + 50)}  `,
    });

    expect(result.advisor_code).toHaveLength(MAX_TRACKING_PARAM_VALUE_LENGTH);
  });

  it("drops empty and non-string values", () => {
    const result = sanitizeTrackingParams(["advisor_code", "source"], {
      advisor_code: "   ",
      source: 123,
    });

    expect(result).toEqual({});
  });

  it("returns nothing when the form declares no hidden fields", () => {
    expect(sanitizeTrackingParams([], { advisor_code: "RAVI01" })).toEqual({});
    expect(
      sanitizeTrackingParams(undefined, { advisor_code: "RAVI01" }),
    ).toEqual({});
  });

  it("parses tracking params in respondent metadata", () => {
    const metadata = respondentMetadataSchema.parse({
      trackingParams: { advisor_code: "RAVI01" },
    });

    expect(metadata.trackingParams).toEqual({ advisor_code: "RAVI01" });
  });
});

describe("hiddenFieldsSchema", () => {
  it("normalizes names to lowercase and trims whitespace", () => {
    expect(hiddenFieldsSchema.parse([" Advisor_Code "])).toEqual([
      "advisor_code",
    ]);
  });

  it("rejects invalid characters", () => {
    expect(() => hiddenFieldsSchema.parse(["advisor-code"])).toThrow();
  });

  it("rejects duplicate names", () => {
    expect(() =>
      hiddenFieldsSchema.parse(["advisor_code", "Advisor_Code"]),
    ).toThrow(/unique/);
  });

  it("normalizes spreadsheet headers for matching", () => {
    expect(normalizeHiddenFieldName(" Advisor Code ")).toBe("advisor_code");
    expect(normalizeHiddenFieldName("ADVISOR_CODE")).toBe("advisor_code");
  });
});
