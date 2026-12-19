import { describe, expect, it } from "bun:test";
import { createTranslator } from ".";
import en from "./viewer/en.json";
import hi from "./viewer/hi.json";

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)]
    .map((match) => match[1] ?? "")
    .sort();
}

describe("viewer dictionaries", () => {
  it("has exactly the same keys in every language", () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
  });

  it("uses the same placeholders per key and has no empty values", () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim().length).toBeGreaterThan(0);
      expect(placeholders((hi as Record<string, string>)[key] ?? "")).toEqual(
        placeholders(value),
      );
    }
  });

  it("localizes the number field tap hint", () => {
    expect(createTranslator("en").t("number.tapHint")).toBe(
      "Tap the number to type",
    );
    expect(createTranslator("hi").t("number.tapHint")).toBe(
      "टाइप करने के लिए संख्या पर टैप करें",
    );
  });

  it("selects plural forms and interpolates parameters", () => {
    const translator = createTranslator("en");

    expect(translator.tPlural("group.entryCountExactly", 1)).toBe("1 entry");
    expect(translator.tPlural("group.entryCountExactly", 2)).toBe("2 entries");
    expect(translator.t("language.changeTo", { language: "Hindi" })).toBe(
      "Change language to Hindi",
    );
  });

  it("falls back to English for an unsupported language", () => {
    const translator = createTranslator("fr");
    expect(translator.language).toBe("en");
    expect(translator.t("common.cancel")).toBe("Cancel");
  });

  it("falls back to English when a key is missing from a translation", () => {
    const translator = createTranslator("hi");
    // @ts-expect-error -- intentionally testing a missing key
    expect(translator.t("missing.key")).toBe("missing.key");
  });
});
