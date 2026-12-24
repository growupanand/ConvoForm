import {
  AsYouType,
  type CountryCode,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";
import phoneExamples from "libphonenumber-js/examples.mobile.json";

export type PhoneCountry = {
  code: string;
  name: string;
  dialCode: string;
  flag: string;
};

export const POPULAR_PHONE_COUNTRY_CODES = [
  "IN",
  "US",
  "GB",
  "CA",
  "AU",
  "AE",
  "SG",
  "DE",
];

export function getPhoneCountryFlag(countryCode: string) {
  return countryCode
    .toUpperCase()
    .split("")
    .map((char) => String.fromCodePoint(0x1f1e6 + char.charCodeAt(0) - 65))
    .join("");
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

const PHONE_COUNTRY_LIST: PhoneCountry[] = getCountries()
  .map((code) => ({
    code,
    name: regionNames.of(code) ?? code,
    dialCode: getCountryCallingCode(code),
    flag: getPhoneCountryFlag(code),
  }))
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

export const PHONE_COUNTRIES: PhoneCountry[] = PHONE_COUNTRY_LIST;

const PHONE_COUNTRY_BY_CODE = new Map(
  PHONE_COUNTRIES.map((country) => [country.code, country]),
);

export const DEFAULT_PHONE_COUNTRY: PhoneCountry = PHONE_COUNTRY_BY_CODE.get(
  "IN",
) ??
  PHONE_COUNTRIES[0] ?? {
    code: "IN",
    name: "India",
    dialCode: "91",
    flag: "🇮🇳",
  };

const PHONE_EXAMPLES: Record<string, string> = phoneExamples;

export function getPhoneCountry(countryCode: string | null | undefined) {
  if (!countryCode) return null;
  return PHONE_COUNTRY_BY_CODE.get(countryCode.toUpperCase()) ?? null;
}

export function getPhoneCountryCodeFromLocales(
  locales: readonly string[],
  fallback = DEFAULT_PHONE_COUNTRY.code,
) {
  // Prefer locales that name a region explicitly before maximizing bare
  // language tags, so ["en", "hi-IN"] still resolves to India.
  for (const locale of locales) {
    if (!locale) continue;

    let region: string | undefined;
    try {
      region = new Intl.Locale(locale).region;
    } catch {
      // Fall through to the manual parse below for non-standard locale tags.
    }
    if (!region) {
      region = /[-_]([A-Za-z]{2})(?:$|[-_])/.exec(locale)?.[1];
    }

    const country = getPhoneCountry(region);
    if (country) return country.code;
  }

  for (const locale of locales) {
    if (!locale) continue;

    let region: string | undefined;
    try {
      region = new Intl.Locale(locale).maximize().region;
    } catch {
      continue;
    }

    const country = getPhoneCountry(region);
    if (country) return country.code;
  }

  return getPhoneCountry(fallback)?.code ?? DEFAULT_PHONE_COUNTRY.code;
}

export function formatNationalPhoneDigits(
  countryCode: string | null | undefined,
  digits: string,
) {
  if (!digits) return "";
  const country = getPhoneCountry(countryCode);
  if (!country) return digits;

  try {
    const nationalFormat = new AsYouType(country.code as CountryCode).input(
      digits,
    );
    if (nationalFormat !== digits) {
      return nationalFormat;
    }

    // Some countries (for example the UK) only group national digits when
    // the national prefix is present. Format as international and drop the
    // dial code, which groups those numbers without forcing a leading 0.
    const internationalFormat = new AsYouType().input(
      `+${country.dialCode}${digits}`,
    );
    const prefix = `+${country.dialCode}`;
    if (internationalFormat.startsWith(`${prefix} `)) {
      return internationalFormat.slice(prefix.length + 1);
    }
    if (internationalFormat.startsWith(prefix)) {
      return internationalFormat.slice(prefix.length).trimStart();
    }

    return nationalFormat;
  } catch {
    return digits;
  }
}

export function getPhoneCountryPlaceholder(
  countryCode: string | null | undefined,
) {
  const country = getPhoneCountry(countryCode);
  if (!country) return "";
  const example = PHONE_EXAMPLES[country.code];
  return example ? formatNationalPhoneDigits(country.code, example) : "";
}

export function formatInternationalPhoneFromParts(
  countryCode: string | null | undefined,
  nationalDigits: string,
) {
  const country = getPhoneCountry(countryCode);
  if (!country || !nationalDigits) return "";

  const formattedNational = formatNationalPhoneDigits(
    country.code,
    nationalDigits,
  );
  return `+${country.dialCode} ${formattedNational}`;
}

function getCountryCodeForParsedNumber(
  parsedCountry: PhoneCountry,
  fallbackCountry: PhoneCountry,
) {
  // Shared dial codes (for example +44 or +1) can resolve to another
  // territory. Keep the respondent's current country when it uses the same
  // dial code so editing an entry does not flip the flag.
  return parsedCountry.dialCode === fallbackCountry.dialCode
    ? fallbackCountry.code
    : parsedCountry.code;
}

export type PhoneInputResolution =
  | { kind: "parsed"; countryCode: string; nationalDigits: string }
  | { kind: "text"; text: string };

/**
 * Resolves what the phone input should do with raw typed text. National input
 * goes straight to digits; an international prefix stays visible as raw text
 * until libphonenumber can identify its country, then resolves to parts.
 */
export function resolvePhoneInputText(
  raw: string,
  currentCountryCode = DEFAULT_PHONE_COUNTRY.code,
): PhoneInputResolution {
  const currentCountry =
    getPhoneCountry(currentCountryCode) ?? DEFAULT_PHONE_COUNTRY;
  const trimmed = raw.trim();

  if (!trimmed.startsWith("+")) {
    return {
      kind: "parsed",
      countryCode: currentCountry.code,
      nationalDigits: raw.replace(/\D/g, ""),
    };
  }

  const parsed = parsePhoneNumberFromString(trimmed);
  const parsedCountry = getPhoneCountry(parsed?.country);
  if (!parsed || !parsedCountry) {
    return { kind: "text", text: raw };
  }

  return {
    kind: "parsed",
    countryCode: getCountryCodeForParsedNumber(parsedCountry, currentCountry),
    nationalDigits: parsed.nationalNumber,
  };
}

export function splitPhoneValueIntoCountryAndDigits(
  value: string,
  fallbackCountryCode = DEFAULT_PHONE_COUNTRY.code,
) {
  const trimmed = value.trim();
  const fallbackCountry =
    getPhoneCountry(fallbackCountryCode) ?? DEFAULT_PHONE_COUNTRY;

  if (!trimmed) {
    return {
      countryCode: fallbackCountry.code,
      nationalDigits: "",
    };
  }

  if (trimmed.startsWith("+")) {
    const parsed = parsePhoneNumberFromString(trimmed);
    const parsedCountry = getPhoneCountry(parsed?.country);
    if (parsed && parsedCountry) {
      return {
        countryCode: getCountryCodeForParsedNumber(
          parsedCountry,
          fallbackCountry,
        ),
        nationalDigits: parsed.nationalNumber,
      };
    }
  }

  return {
    countryCode: fallbackCountry.code,
    nationalDigits: trimmed.replace(/\D/g, ""),
  };
}

export function normalizeInternationalPhoneNumber(value: string) {
  const trimmed = value.trim();
  if (!trimmed.startsWith("+")) return null;

  const parsed = parsePhoneNumberFromString(trimmed);
  if (!parsed?.isValid() || !getPhoneCountry(parsed.country)) {
    return null;
  }

  return parsed.formatInternational();
}

const PHONE_MIN_DIGITS = 7;
const PHONE_MAX_DIGITS = 15; // E.164 maximum, including country code
// Optional leading "+", then digits or a parenthesized digit group, with
// separators only between groups. Trailing or arbitrary punctuation fails.
const PHONE_FORMAT_PATTERN = /^(?:\+\d|\(\d+\)|\d)(?:[ .-]*(?:\(\d+\)|\d))*$/;

/**
 * Free-form validation for phone fields where a country code is optional and
 * no country is selected. Required-country fields use libphonenumber instead.
 */
export function isValidPhoneNumber(value: string) {
  const trimmed = value.trim();
  if (!PHONE_FORMAT_PATTERN.test(trimmed)) {
    return false;
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < PHONE_MIN_DIGITS || digits.length > PHONE_MAX_DIGITS) {
    return false;
  }

  // Placeholder entries like "0000000000" or "1111111111" are not phones.
  return new Set(digits).size > 1;
}
