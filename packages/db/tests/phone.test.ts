import { describe, expect, it } from "bun:test";
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_COUNTRIES,
  formatInternationalPhoneFromParts,
  formatNationalPhoneDigits,
  getPhoneCountry,
  getPhoneCountryCodeFromLocales,
  getPhoneCountryPlaceholder,
  normalizeInternationalPhoneNumber,
  resolvePhoneInputText,
  splitPhoneValueIntoCountryAndDigits,
} from "../src/schema/formFields/phone";

describe("phone country helpers", () => {
  it("exposes a sorted country list with dial codes and flags", () => {
    expect(PHONE_COUNTRIES.length).toBeGreaterThan(200);
    expect(getPhoneCountry("in")?.name).toBe("India");
    expect(getPhoneCountry("IN")?.dialCode).toBe("91");
    expect(getPhoneCountry("US")?.dialCode).toBe("1");
    expect(getPhoneCountry("ZZ")).toBeNull();
    expect(DEFAULT_PHONE_COUNTRY.code).toBe("IN");
  });

  it("detects the initial country from browser locales and falls back safely", () => {
    expect(getPhoneCountryCodeFromLocales(["en-US"])).toBe("US");
    expect(getPhoneCountryCodeFromLocales(["en-GB"])).toBe("GB");
    expect(getPhoneCountryCodeFromLocales(["de"])).toBe("DE");
    expect(getPhoneCountryCodeFromLocales(["fr"])).toBe("FR");
    expect(getPhoneCountryCodeFromLocales(["hi-IN"])).toBe("IN");
    expect(getPhoneCountryCodeFromLocales(["en", "hi-IN"])).toBe("IN");
    expect(getPhoneCountryCodeFromLocales(["xx-YY"], "IN")).toBe("IN");
  });

  it("formats national digits for the selected country", () => {
    expect(formatNationalPhoneDigits("IN", "9876543210")).toBe("98765 43210");
    expect(formatNationalPhoneDigits("US", "2125551234")).toBe(
      "(212) 555-1234",
    );
    expect(formatNationalPhoneDigits("GB", "7400123456")).toBe("7400 123456");
    expect(formatNationalPhoneDigits(null, "12345")).toBe("12345");
    expect(getPhoneCountryPlaceholder("GB")).toBe("7400 123456");
  });

  it("formats and splits international values", () => {
    expect(formatInternationalPhoneFromParts("IN", "9876543210")).toBe(
      "+91 98765 43210",
    );
    expect(
      splitPhoneValueIntoCountryAndDigits("+1 212 555 1234", "IN"),
    ).toEqual({
      countryCode: "US",
      nationalDigits: "2125551234",
    });
    expect(
      splitPhoneValueIntoCountryAndDigits("+91 98765 43210", "IN"),
    ).toEqual({
      countryCode: "IN",
      nationalDigits: "9876543210",
    });
    expect(
      splitPhoneValueIntoCountryAndDigits("+44 7911 123456", "GB"),
    ).toEqual({
      countryCode: "GB",
      nationalDigits: "7911123456",
    });
    expect(splitPhoneValueIntoCountryAndDigits("9876543210", "IN")).toEqual({
      countryCode: "IN",
      nationalDigits: "9876543210",
    });
    expect(splitPhoneValueIntoCountryAndDigits("", "IN")).toEqual({
      countryCode: "IN",
      nationalDigits: "",
    });
  });

  it("keeps unparsed international text while typing and resolves valid input", () => {
    expect(resolvePhoneInputText("+", "IN")).toEqual({
      kind: "text",
      text: "+",
    });
    expect(resolvePhoneInputText("+1", "IN")).toEqual({
      kind: "text",
      text: "+1",
    });
    expect(resolvePhoneInputText("+1 415", "IN")).toEqual({
      kind: "text",
      text: "+1 415",
    });
    expect(resolvePhoneInputText("+1 415 555 2671", "IN")).toEqual({
      kind: "parsed",
      countryCode: "US",
      nationalDigits: "4155552671",
    });
    expect(resolvePhoneInputText("9876543210", "IN")).toEqual({
      kind: "parsed",
      countryCode: "IN",
      nationalDigits: "9876543210",
    });
  });

  it("normalizes valid international numbers and rejects local or invalid ones", () => {
    expect(normalizeInternationalPhoneNumber("+919876543210")).toBe(
      "+91 98765 43210",
    );
    expect(normalizeInternationalPhoneNumber("+1 212 555 1234")).toBe(
      "+1 212 555 1234",
    );
    expect(normalizeInternationalPhoneNumber("9876543210")).toBeNull();
    expect(
      normalizeInternationalPhoneNumber("92384723847823478234"),
    ).toBeNull();
    expect(normalizeInternationalPhoneNumber("+91 00000 00000")).toBeNull();
  });
});
