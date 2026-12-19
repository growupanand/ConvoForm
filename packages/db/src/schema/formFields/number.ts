import { z } from "zod/v4";

/**
 * Shared Number field definitions.
 *
 * This module is imported by the editor, the respondent UI, the API and the
 * conversation engine. Keep it free of React, Node and AI imports so it stays
 * safe to bundle for the browser.
 */

export const numberInputConfigSchema = z
  .object({
    placeholder: z.string().trim().max(100).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().positive().finite().optional(),
    allowDecimals: z.boolean().optional().default(false),
    showSlider: z.boolean().optional().default(false),
    prefix: z.string().trim().max(12).optional(),
    suffix: z.string().trim().max(12).optional(),
  })
  .superRefine((config, ctx) => {
    if (
      config.min !== undefined &&
      config.max !== undefined &&
      config.min >= config.max
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: "Max must be greater than min",
      });
    }

    if (!config.allowDecimals) {
      for (const key of ["min", "max", "step"] as const) {
        const value = config[key];
        if (value !== undefined && !Number.isInteger(value)) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "Use whole numbers or allow decimals",
          });
        }
      }
    }
  });

export type NumberInputConfigSchema = z.infer<typeof numberInputConfigSchema>;

/** Rough cap for a numeric answer, including sign and decimal point. */
export const NUMBER_INPUT_MAX_LENGTH = 20;

export type NumberValidationErrorCode =
  | "required"
  | "notANumber"
  | "wholeNumber"
  | "between"
  | "atLeast"
  | "atMost";

export type NumberAnswerValidationResult =
  | { isValid: true; answer: string; errorCode: null }
  | { isValid: false; answer: string; errorCode: NumberValidationErrorCode };

type NumberConfigLike = Partial<
  Pick<
    NumberInputConfigSchema,
    "min" | "max" | "step" | "allowDecimals" | "prefix" | "suffix"
  >
>;

// ---------------------------------------------------------------------------
// Unicode and paste normalization
// ---------------------------------------------------------------------------

const DIGIT_BLOCK_STARTS = [
  0x0660, // Arabic-Indic
  0x06f0, // Extended Arabic-Indic / Persian
  0x0966, // Devanagari
  0x09e6, // Bengali
  0x0a66, // Gurmukhi
  0x0ae6, // Gujarati
  0x0b66, // Oriya
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
  0x0e50, // Thai
  0x0ed0, // Lao
  0x1040, // Myanmar
  0x17e0, // Khmer
  0xff10, // Full-width
] as const;

/** Convert Unicode digits, minus signs and full-width separators to ASCII. */
export function normalizeUnicodeNumberText(input: string) {
  let output = "";

  for (const character of input) {
    const codePoint = character.codePointAt(0) ?? 0;

    if (
      codePoint === 0x2212 || // Unicode minus
      codePoint === 0xff0d || // Full-width minus
      codePoint === 0x2010 ||
      codePoint === 0x2011 ||
      codePoint === 0x2012 ||
      codePoint === 0x2013
    ) {
      output += "-";
      continue;
    }

    if (codePoint === 0xff0b) {
      output += "+";
      continue;
    }

    if (codePoint === 0xff0e) {
      output += ".";
      continue;
    }

    if (codePoint === 0xff0c) {
      output += ",";
      continue;
    }

    let converted: string | undefined;
    for (const blockStart of DIGIT_BLOCK_STARTS) {
      if (codePoint >= blockStart && codePoint <= blockStart + 9) {
        converted = String(codePoint - blockStart);
        break;
      }
    }

    output += converted ?? character;
  }

  return output;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripConfiguredAffixes(
  text: string,
  config: Partial<Pick<NumberInputConfigSchema, "prefix" | "suffix">>,
) {
  let next = text;
  const prefix = config.prefix?.trim();
  const suffix = config.suffix?.trim();

  if (prefix) {
    const prefixPattern = new RegExp(
      `^\\s*${escapeRegExp(normalizeUnicodeNumberText(prefix))}\\s*`,
      "i",
    );
    next = next.replace(prefixPattern, "");
  }

  if (suffix) {
    const suffixPattern = new RegExp(
      `\\s*${escapeRegExp(normalizeUnicodeNumberText(suffix))}\\s*$`,
      "i",
    );
    next = next.replace(suffixPattern, "");
  }

  return next;
}

function sanitizeNumericText(
  raw: string,
  config: Partial<Pick<NumberInputConfigSchema, "prefix" | "suffix">>,
) {
  let text = normalizeUnicodeNumberText(raw).trim();
  text = stripConfiguredAffixes(text, config);

  // Spaces (including grouping spaces such as "1 250") are never meaningful
  // in a canonical number.
  text = text.replace(/\s+/g, "");

  // Strip currency symbols and common unit punctuation.
  text = text.replace(/\p{Sc}/gu, "");
  text = text.replace(/%/g, "");

  // A pasted value such as "25yrs" carries a trailing unit. Keep the numeric
  // prefix only when it is followed solely by letters; "1e3" stays invalid.
  const trailingUnit = /^([+-]?(?:\d[\d.,]*|\.\d*))([a-zA-Z]+)$/.exec(text);
  if (trailingUnit?.[1]) {
    text = trailingUnit[1];
  }

  let sign = "";
  if (text.startsWith("-") || text.startsWith("+")) {
    sign = text.startsWith("-") ? "-" : "";
    text = text.slice(1);
  }

  if (text.includes(".")) {
    // Commas alongside a decimal point are grouping separators.
    text = text.replace(/,/g, "");
  } else if (text.includes(",")) {
    const groupedInteger = /^[1-9]\d{0,2}(,\d{3})+$/.test(text);
    if (groupedInteger) {
      text = text.replace(/,/g, "");
    } else {
      const commaCount = text.split(",").length - 1;
      if (commaCount === 1) {
        // Accept the decimal comma when the value isn't a valid grouping.
        text = text.replace(",", ".");
      } else {
        text = text.replace(/,/g, "");
      }
    }
  }

  return `${sign}${text}`;
}

/**
 * Light normalization applied while typing so intermediate values ("-",
 * "12.", "-0.", ".5") stay editable.
 */
export function normalizeNumberTyping(
  raw: string,
  config: Partial<Pick<NumberInputConfigSchema, "allowDecimals">>,
) {
  let text = normalizeUnicodeNumberText(raw).replace(/\s+/g, "");

  if (config.allowDecimals) {
    const commaCount = text.split(",").length - 1;
    if (commaCount === 1 && !text.includes(".")) {
      text = text.replace(",", ".");
    }
  }

  return text;
}

/**
 * Normalization applied on paste and inside `validateNumberAnswer`. Strips
 * configured affixes, currency symbols, spaces and grouping separators.
 */
export function normalizeNumberPastedText(
  raw: string,
  config: Partial<Pick<NumberInputConfigSchema, "prefix" | "suffix">> = {},
) {
  return sanitizeNumericText(raw, config);
}

/**
 * Whether an editable draft is numeric for this configuration. Keeps
 * intermediate states ("", "-", "12.", ".5") but rejects letters, extra
 * operators and separators the field cannot accept.
 */
export function isAllowedNumberDraft(
  raw: string,
  config: Partial<Pick<NumberInputConfigSchema, "allowDecimals" | "min">> = {},
) {
  const text = normalizeNumberTyping(raw, config);
  if (!text) return true;

  const negativesAllowed = config.min === undefined || config.min < 0;
  if (!negativesAllowed && text.startsWith("-")) return false;

  const pattern = config.allowDecimals ? /^-?(?:\d*\.?\d*)$/ : /^-?\d*$/;
  return pattern.test(text);
}

function parseNumericDraft(text: string): number | null {
  if (
    !text ||
    text === "-" ||
    text === "+" ||
    text === "." ||
    text === "-." ||
    text === "+."
  ) {
    return null;
  }

  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text)) {
    return null;
  }

  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Parse the current editable text for stepper/slider controls. */
export function parseNumberDraft(
  raw: string,
  config: Partial<Pick<NumberInputConfigSchema, "allowDecimals">> = {},
) {
  return parseNumericDraft(normalizeNumberTyping(raw, config));
}

// ---------------------------------------------------------------------------
// Validation and canonicalization
// ---------------------------------------------------------------------------

function canonicalizeNormalizedNumberText(normalized: string) {
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(normalized);
  if (!match) return null;

  const sign = match[1] === "-" ? "-" : "";
  const integerPart = match[2] ?? "0";
  const fractionPart = match[3] ?? match[4] ?? "";

  const trimmedInteger = integerPart.replace(/^0+(?=\d)/, "") || "0";
  const trimmedFraction = fractionPart.replace(/0+$/, "");
  const magnitude = trimmedFraction
    ? `${trimmedInteger}.${trimmedFraction}`
    : trimmedInteger;
  const canonical = magnitude === "0" ? "0" : `${sign}${magnitude}`;

  return { canonical, hasFractionDigits: trimmedFraction.length > 0 };
}

/**
 * Validates a number answer for both the respondent UI and the server. The
 * returned `answer` is the canonical plain decimal string when valid.
 */
export function validateNumberAnswer(
  answerText: string,
  config: NumberConfigLike = {},
  options: { required?: boolean } = {},
): NumberAnswerValidationResult {
  const required = options.required ?? true;
  const trimmed = answerText.trim();

  if (!trimmed) {
    if (!required) {
      return { isValid: true, answer: "", errorCode: null };
    }
    return { isValid: false, answer: answerText, errorCode: "required" };
  }

  const normalized = sanitizeNumericText(answerText, config);
  if (!normalized || normalized.length > NUMBER_INPUT_MAX_LENGTH) {
    return { isValid: false, answer: answerText, errorCode: "notANumber" };
  }

  const canonicalResult = canonicalizeNormalizedNumberText(normalized);
  if (!canonicalResult) {
    return { isValid: false, answer: answerText, errorCode: "notANumber" };
  }

  if (!config.allowDecimals && canonicalResult.hasFractionDigits) {
    return { isValid: false, answer: answerText, errorCode: "wholeNumber" };
  }

  const numericValue = Number(canonicalResult.canonical);
  if (!Number.isFinite(numericValue)) {
    return { isValid: false, answer: answerText, errorCode: "notANumber" };
  }

  const { min, max } = config;
  if (min !== undefined && numericValue < min) {
    return {
      isValid: false,
      answer: answerText,
      errorCode: max !== undefined ? "between" : "atLeast",
    };
  }

  if (max !== undefined && numericValue > max) {
    return {
      isValid: false,
      answer: answerText,
      errorCode: min !== undefined ? "between" : "atMost",
    };
  }

  return {
    isValid: true,
    answer: canonicalResult.canonical,
    errorCode: null,
  };
}

// ---------------------------------------------------------------------------
// Stepper / slider helpers
// ---------------------------------------------------------------------------

export function getNumberStep(
  config: Partial<Pick<NumberInputConfigSchema, "step">>,
) {
  const step = config.step ?? 1;
  return Number.isFinite(step) && step > 0 ? step : 1;
}

export function getDecimalPlaces(value: number) {
  if (!Number.isFinite(value)) return 0;
  const text = String(value);
  if (text.includes("e-")) {
    const [base = "", exponent = "0"] = text.split("e-");
    return (base.split(".")[1]?.length ?? 0) + Number(exponent);
  }
  return text.split(".")[1]?.length ?? 0;
}

/** Decimal-safe addition so 0.1 + 0.2 stays 0.3. */
export function addDecimalNumbers(left: number, right: number) {
  const decimals = Math.max(getDecimalPlaces(left), getDecimalPlaces(right));
  const scale = 10 ** Math.min(decimals, 12);
  const result = (Math.round(left * scale) + Math.round(right * scale)) / scale;
  return Object.is(result, -0) ? 0 : result;
}

export function clampNumberToConfig(
  value: number,
  config: Partial<Pick<NumberInputConfigSchema, "min" | "max">>,
) {
  let next = value;
  if (config.min !== undefined && next < config.min) next = config.min;
  if (config.max !== undefined && next > config.max) next = config.max;
  return Object.is(next, -0) ? 0 : next;
}

export function getNumberStepStartValue(
  direction: 1 | -1,
  config: Partial<Pick<NumberInputConfigSchema, "min" | "max">>,
) {
  if (direction > 0) {
    return clampNumberToConfig(config.min ?? 0, config);
  }

  if (config.max !== undefined && config.max < 0) {
    return config.max;
  }

  if (config.min !== undefined && config.min > 0) {
    return config.min;
  }

  return 0;
}

/**
 * Steps a value by `step`, clamping to min/max. Passing `null` applies the
 * documented empty-input start values instead of adding a step.
 */
export function stepNumberValue(
  current: number | null,
  direction: 1 | -1,
  config: Partial<
    Pick<NumberInputConfigSchema, "min" | "max" | "step" | "allowDecimals">
  >,
) {
  if (current === null || !Number.isFinite(current)) {
    return clampNumberToConfig(
      getNumberStepStartValue(direction, config),
      config,
    );
  }

  const next = addDecimalNumbers(current, direction * getNumberStep(config));
  return clampNumberToConfig(next, config);
}

export function canDecreaseNumber(
  current: number | null,
  config: Partial<Pick<NumberInputConfigSchema, "min">>,
) {
  if (current === null || !Number.isFinite(current)) return true;
  return config.min === undefined || current > config.min;
}

export function canIncreaseNumber(
  current: number | null,
  config: Partial<Pick<NumberInputConfigSchema, "max">>,
) {
  if (current === null || !Number.isFinite(current)) return true;
  return config.max === undefined || current < config.max;
}

/** Format a stepped number without floating point artifacts. */
export function formatNumberValue(
  value: number,
  config: Partial<Pick<NumberInputConfigSchema, "step" | "min" | "max">> = {},
) {
  if (!Number.isFinite(value)) return "";
  const decimals = Math.max(
    getDecimalPlaces(value),
    getDecimalPlaces(config.step ?? 1),
    getDecimalPlaces(config.min ?? 0),
    getDecimalPlaces(config.max ?? 0),
  );
  const boundedDecimals = Math.min(decimals, 10);
  const fixed = value.toFixed(boundedDecimals);
  const match = canonicalizeNormalizedNumberText(fixed);
  return match?.canonical ?? String(value);
}

export function getNumberSliderValue(
  current: number | null,
  config: Partial<Pick<NumberInputConfigSchema, "min" | "max">>,
) {
  const min = config.min ?? 0;
  const max = config.max ?? min;
  if (current === null || !Number.isFinite(current)) return min;
  return Math.min(max, Math.max(min, current));
}

export function toggleNumberSignText(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return "-";
  if (trimmed.startsWith("-")) return trimmed.slice(1);
  if (trimmed.startsWith("+")) return `-${trimmed.slice(1)}`;
  return `-${trimmed}`;
}

/** Valid, representative value for the design preview's local advance. */
export function getNumberSampleAnswer(
  config: Partial<
    Pick<NumberInputConfigSchema, "min" | "max" | "step" | "allowDecimals">
  >,
) {
  const step = getNumberStep(config);

  if (config.min !== undefined && config.max !== undefined) {
    const midpoint = addDecimalNumbers(config.min, config.max) / 2;
    const stepsFromMin = Math.floor((midpoint - config.min) / step);
    let value = addDecimalNumbers(config.min, stepsFromMin * step);
    value = clampNumberToConfig(value, config);
    return formatNumberValue(value, { ...config, step });
  }

  if (config.min !== undefined) {
    return formatNumberValue(config.min, { ...config, step });
  }

  if (config.max !== undefined) {
    const value = Math.min(0, config.max);
    return formatNumberValue(value, { ...config, step });
  }

  return "25";
}

/** Prefix/suffix formatting shared by the table, stats and slider labels. */
export function formatNumberWithAffixes(
  value: string | number,
  config: Partial<Pick<NumberInputConfigSchema, "prefix" | "suffix">>,
  options: { locale?: string; group?: boolean } = {},
) {
  const numeric = typeof value === "number" ? value : Number(value);
  const formatted =
    Number.isFinite(numeric) && options.group !== false
      ? new Intl.NumberFormat(options.locale, {
          maximumFractionDigits: 10,
        }).format(numeric)
      : String(value);
  const prefix = config.prefix?.trim() ?? "";
  const suffix = config.suffix?.trim() ?? "";
  const prefixText = prefix
    ? /[A-Za-z0-9]$/.test(prefix)
      ? `${prefix} `
      : prefix
    : "";
  const suffixText = suffix
    ? /^[A-Za-z0-9]/.test(suffix)
      ? ` ${suffix}`
      : suffix
    : "";
  return `${prefixText}${formatted}${suffixText}`;
}
