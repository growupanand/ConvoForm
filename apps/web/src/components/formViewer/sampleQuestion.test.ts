import { describe, expect, it } from "bun:test";

import { buildSampleQuestion } from "./sampleQuestion";

describe("buildSampleQuestion", () => {
  it("uses the field description as the sample question", () => {
    expect(
      buildSampleQuestion({
        fieldName: "Email",
        fieldDescription: "Tell me your work email address",
      }),
    ).toBe("Tell me your work email address");
  });

  it("trims the field description", () => {
    expect(
      buildSampleQuestion({
        fieldName: "Email",
        fieldDescription: "  Tell me your work email address  ",
      }),
    ).toBe("Tell me your work email address");
  });

  it("falls back to a template from the field name", () => {
    expect(
      buildSampleQuestion({
        fieldName: "Email address",
        fieldDescription: "",
      }),
    ).toBe("What's your Email address?");
  });

  it("uses the template when the description is only whitespace", () => {
    expect(
      buildSampleQuestion({
        fieldName: "Phone number",
        fieldDescription: "   ",
      }),
    ).toBe("What's your Phone number?");
  });

  it("uses a generic fallback when both name and description are empty", () => {
    expect(
      buildSampleQuestion({
        fieldName: "   ",
        fieldDescription: "  ",
      }),
    ).toBe("What's your answer?");
  });
});
