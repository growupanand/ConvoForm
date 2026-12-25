import { describe, expect, it } from "bun:test";

import {
  fillHiddenFieldPlaceholders,
  findUnfinishedPlaceholder,
  getSampleHiddenFieldValues,
  personalizeFormText,
  resolveFormText,
} from "../src/schema";

const fill = (text: string, values: Record<string, string> = {}) =>
  fillHiddenFieldPlaceholders(text, ["city", "name"], values);

describe("fillHiddenFieldPlaceholders", () => {
  it("fills every declared placeholder", () => {
    expect(
      fill("{{name}}, welcome to {{city}}. {{city}} is great", {
        city: "Pune",
        name: "Asha",
      }),
    ).toBe("Asha, welcome to Pune. Pune is great");
  });

  it("prefers the value over the fallback", () => {
    expect(fill("Hi {{city|there}}", { city: "Pune" })).toBe("Hi Pune");
    expect(fill("Hi {{city|there}}")).toBe("Hi there");
    expect(fill("Hi {{city|there}}", { city: "" })).toBe("Hi there");
  });

  it("shows nothing when there is no value and no fallback", () => {
    expect(fill("Hi {{city}}!")).toBe("Hi !");
    expect(fill("Hi {{city|}}!")).toBe("Hi !");
  });

  it("ignores case and spaces around names", () => {
    expect(fill("{{ City | there }}", { city: "Pune" })).toBe("Pune");
    expect(fill("{{ City | there }}")).toBe("there");
  });

  it("never reads undeclared names and never leaves their braces", () => {
    expect(fill("Hi {{secret}}!", { secret: "x" })).toBe("Hi !");
    expect(fill("Hi {{first name|friend}}!")).toBe("Hi friend!");
    expect(
      fillHiddenFieldPlaceholders("{{city|there}}", undefined, {
        city: "Pune",
      }),
    ).toBe("there");
  });

  it("inserts values literally, in one pass", () => {
    expect(
      fill("{{city}} / {{name}}", { city: "{{name}} $& $1", name: "<b>A</b>" }),
    ).toBe("{{name}} $& $1 / <b>A</b>");
  });

  it("does not read inherited object properties", () => {
    expect(
      fillHiddenFieldPlaceholders("{{constructor|ok}}", ["constructor"], {}),
    ).toBe("ok");
  });

  it("drops stray double braces but keeps single ones", () => {
    expect(fill("Hi {{city")).toBe("Hi city");
    expect(fill("Hi city}}, {{name|you}}")).toBe("Hi city, you");
    expect(fill("Use {city}")).toBe("Use {city}");
  });
});

describe("findUnfinishedPlaceholder", () => {
  it("finds a placeholder that is never closed", () => {
    expect(findUnfinishedPlaceholder("Hi {{city, welcome")).toBe("{{city,");
    expect(findUnfinishedPlaceholder("{{name}} from {{ city")).toBe("{{city");
    expect(findUnfinishedPlaceholder("Hi {{city|there")).toBe("{{city");
  });

  it("is null when every placeholder is closed", () => {
    expect(findUnfinishedPlaceholder("Hi {{city|there}} {x}")).toBeNull();
    expect(findUnfinishedPlaceholder("Hi")).toBeNull();
  });
});

describe("personalizeFormText", () => {
  const form = {
    defaultLanguage: "en",
    welcomeScreenTitle: "Welcome to {{city|our office}}",
    welcomeScreenMessage: "Hi {{name|there}}",
    welcomeScreenCTALabel: "Start in {{city|town}}",
    customEndScreenMessage: "See you in {{city|town}}",
    endScreenCTALabel: "{{city}}",
    organizationName: "{{city}} Ltd",
    translations: {
      hi: {
        form: { welcomeScreenTitle: "{{city|दफ़्तर}} में स्वागत है" },
        fields: {},
        sources: {},
      },
    },
  };

  it("fills the welcome and end screen text only", () => {
    expect(
      personalizeFormText(resolveFormText(form, "en"), ["city"], {
        city: "Pune",
      }),
    ).toEqual({
      welcomeScreenTitle: "Welcome to Pune",
      welcomeScreenMessage: "Hi there",
      welcomeScreenCTALabel: "Start in Pune",
      customEndScreenMessage: "See you in Pune",
      endScreenCTALabel: "Pune",
      organizationName: "{{city}} Ltd",
    });
  });

  it("fills translated text", () => {
    const text = resolveFormText(form, "hi");

    expect(
      personalizeFormText(text, ["city"], { city: "Pune" }).welcomeScreenTitle,
    ).toBe("Pune में स्वागत है");
    expect(personalizeFormText(text, ["city"], {}).welcomeScreenTitle).toBe(
      "दफ़्तर में स्वागत है",
    );
  });

  it("returns null for end screen text that ends up blank", () => {
    const text = personalizeFormText(
      { ...resolveFormText(form, "en"), customEndScreenMessage: " {{city}} " },
      ["city"],
      {},
    );

    expect(text.customEndScreenMessage).toBeNull();
    expect(text.endScreenCTALabel).toBeNull();
  });
});

describe("getSampleHiddenFieldValues", () => {
  it("describes each field in words", () => {
    expect(getSampleHiddenFieldValues(["city", "advisor_code"])).toEqual({
      city: "Sample city",
      advisor_code: "Sample advisor code",
    });
  });
});
