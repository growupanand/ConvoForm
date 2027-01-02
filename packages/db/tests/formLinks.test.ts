import { describe, expect, it } from "bun:test";
import {
  formSubmissionSchema,
  patchFormSchema,
} from "../src/schema/forms/validation";

const patch = (endScreenCTAUrl: string) =>
  patchFormSchema.safeParse({ id: "form_1", endScreenCTAUrl }).success;

describe("end screen link", () => {
  it("accepts only web addresses", () => {
    expect(patch("https://example.com/thanks?a=1")).toBe(true);
    expect(patch("http://localhost:3000")).toBe(true);
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,hi",
      "file:///etc/hosts",
      "not a url",
    ]) {
      expect(patch(url)).toBe(false);
    }
  });

  it("does not stop an older form with another link from opening", () => {
    const { endScreenCTAUrl } = formSubmissionSchema.shape;
    expect(endScreenCTAUrl.safeParse("mailto:team@example.com").success).toBe(
      true,
    );
  });
});
