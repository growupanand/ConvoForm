import { describe, expect, it } from "bun:test";
import { canRecordSession } from "./sessionRecording";

describe("canRecordSession", () => {
  it("never records a respondent filling in a form", () => {
    expect(canRecordSession("/view/form_1")).toBe(false);
    expect(canRecordSession("/view/demo")).toBe(false);
  });

  it("records signed-in pages but not marketing pages", () => {
    expect(canRecordSession("/dashboard")).toBe(true);
    expect(canRecordSession("/")).toBe(false);
    expect(canRecordSession("/privacy")).toBe(false);
    expect(canRecordSession(null)).toBe(false);
  });
});
