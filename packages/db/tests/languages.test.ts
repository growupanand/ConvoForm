import { describe, expect, it } from "bun:test";
import {
  DEFAULT_LANGUAGE,
  getFormLanguages,
  matchAcceptLanguage,
  normalizeLanguageCode,
} from "../src/schema/forms/languages";

describe("language registry", () => {
  it("normalizes case and region variants", () => {
    expect(normalizeLanguageCode("hi-IN")).toBe("hi");
    expect(normalizeLanguageCode("HI")).toBe("hi");
    expect(normalizeLanguageCode(" en_US ")).toBe("en");
    expect(normalizeLanguageCode("fr")).toBeNull();
    expect(normalizeLanguageCode("")).toBeNull();
    expect(normalizeLanguageCode(null)).toBeNull();
  });

  it("matches Accept-Language with q-values and only allowed languages", () => {
    expect(matchAcceptLanguage("fr-FR, hi;q=0.8, en;q=0.5", ["en", "hi"])).toBe(
      "hi",
    );
    expect(matchAcceptLanguage("hi;q=0, en;q=0.5", ["en", "hi"])).toBe("en");
    expect(matchAcceptLanguage("hi-IN", ["hi"])).toBe("hi");
    expect(matchAcceptLanguage("fr-FR", ["en", "hi"])).toBeNull();
    expect(matchAcceptLanguage(null, ["en", "hi"])).toBeNull();
  });

  it("returns the default language first and never duplicates it", () => {
    expect(
      getFormLanguages({
        defaultLanguage: "hi",
        enabledLanguages: ["en", "hi"],
      }),
    ).toEqual(["hi", "en"]);
    expect(getFormLanguages({})).toEqual([DEFAULT_LANGUAGE]);
  });
});
