import { describe, expect, it } from "bun:test";
import { formDesignThemeSchema } from "@convoform/db/src/schema";
import { getFormDesignCssVariables } from "./formDesignStyles";

function makeTheme(fontSize: "small" | "medium" | "large" | "xlarge") {
  return formDesignThemeSchema.parse({ fontSize });
}

describe("getFormDesignCssVariables font size", () => {
  it("keeps the default text tokens unset for medium", () => {
    const variables = getFormDesignCssVariables(makeTheme("medium"));

    expect(variables).toEqual({});
  });

  it("scales Tailwind text-size tokens for larger sizes", () => {
    const variables = getFormDesignCssVariables(makeTheme("large"));

    expect(variables["--text-2xl"]).toBe("1.6875rem");
    expect(variables["--text-5xl"]).toBe("3.375rem");
    expect(variables["--cf-leading-question"]).toBe("1.6875rem");
  });

  it("scales down for small", () => {
    const variables = getFormDesignCssVariables(makeTheme("small"));

    expect(variables["--text-2xl"]).toBe("1.3125rem");
    expect(variables["--text-xs"]).toBe("0.65625rem");
  });
});
