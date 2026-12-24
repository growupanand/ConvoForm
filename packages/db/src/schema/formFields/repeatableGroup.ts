import { z } from "zod/v4";
import { isValidPhoneNumber, normalizeInternationalPhoneNumber } from "./phone";

/**
 * Repeatable group fields ask a fixed set of child fields (`name`, `phone`,
 * `email`) once per entry. The admin configures how many entries a respondent
 * may add; validation per child is fixed in code.
 *
 * This module is shared by the editor, the respondent UI, the conversation
 * engine and channel adapters. Keep it free of React and AI imports.
 */

export const REPEATABLE_GROUP_CHILD_INPUT_TYPES = [
  "text",
  "phone",
  "email",
] as const;

export const repeatableGroupChildInputTypeEnum = z.enum(
  REPEATABLE_GROUP_CHILD_INPUT_TYPES,
);

export type RepeatableGroupChildInputType = z.infer<
  typeof repeatableGroupChildInputTypeEnum
>;

export const REPEATABLE_GROUP_MAX_CHILD_FIELDS = 5;
export const REPEATABLE_GROUP_MAX_ENTRIES = 10;
export const REPEATABLE_GROUP_CHILD_VALUE_MAX_LENGTH = 255;

export const repeatableGroupChildFieldSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Child field name is required")
    .max(50, "Child field name cannot exceed 50 characters")
    .describe("Label shown above this child input in one entry"),
  inputType: repeatableGroupChildInputTypeEnum.describe(
    "Validation type for this child input",
  ),
  requireCountryCode: z
    .boolean()
    .optional()
    .describe(
      "Phone fields only: show the country selector and require an international number. Defaults to true.",
    ),
});

export type RepeatableGroupChildField = z.infer<
  typeof repeatableGroupChildFieldSchema
>;

/** Phone child fields require a country code unless explicitly opted out. */
export function isPhoneCountryCodeRequired(
  childField: Pick<
    RepeatableGroupChildField,
    "inputType" | "requireCountryCode"
  >,
): boolean {
  return (
    childField.inputType === "phone" && childField.requireCountryCode !== false
  );
}

export const repeatableGroupPresetEnum = z.enum(["contacts"]);
export type RepeatableGroupPreset = z.infer<typeof repeatableGroupPresetEnum>;

export const repeatableGroupInputConfigSchema = z
  .object({
    childFields: z
      .array(repeatableGroupChildFieldSchema)
      .min(1, "Add at least one child field")
      .max(
        REPEATABLE_GROUP_MAX_CHILD_FIELDS,
        `A group can have at most ${REPEATABLE_GROUP_MAX_CHILD_FIELDS} child fields`,
      )
      .describe("Fields collected once per entry"),
    minEntries: z
      .number()
      .int()
      .min(1, "A group must require at least one entry")
      .max(REPEATABLE_GROUP_MAX_ENTRIES)
      .default(1)
      .describe("Minimum number of entries a respondent must add"),
    maxEntries: z
      .number()
      .int()
      .min(1)
      .max(
        REPEATABLE_GROUP_MAX_ENTRIES,
        `A group can have at most ${REPEATABLE_GROUP_MAX_ENTRIES} entries`,
      )
      .default(4)
      .describe("Maximum number of entries a respondent may add"),
    preset: repeatableGroupPresetEnum
      .optional()
      .describe("Editor-only preset that produced these child fields"),
  })
  .superRefine((config, ctx) => {
    if (config.minEntries > config.maxEntries) {
      ctx.addIssue({
        code: "custom",
        path: ["minEntries"],
        message: "Minimum entries cannot be greater than maximum entries",
      });
    }

    const seen = new Set<string>();
    for (const [index, childField] of config.childFields.entries()) {
      const key = childField.name.trim().toLowerCase();
      if (!key) continue;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["childFields", index, "name"],
          message: "Child field names must be unique",
        });
      }
      seen.add(key);
    }
  });

export type RepeatableGroupInputConfig = z.infer<
  typeof repeatableGroupInputConfigSchema
>;

export const CONTACTS_PRESET_CHILD_FIELDS: RepeatableGroupChildField[] = [
  { name: "Name", inputType: "text" },
  { name: "Phone", inputType: "phone", requireCountryCode: true },
  { name: "Email", inputType: "email" },
];

export function getRepeatableGroupDefaultConfig(
  preset?: RepeatableGroupPreset,
): RepeatableGroupInputConfig {
  if (preset === "contacts") {
    return {
      childFields: CONTACTS_PRESET_CHILD_FIELDS.map((field) => ({ ...field })),
      minEntries: 1,
      maxEntries: 4,
      preset,
    };
  }

  return {
    childFields: [{ name: "Field 1", inputType: "text" }],
    minEntries: 1,
    maxEntries: 4,
  };
}

// ---------------------------------------------------------------------------
// Localizable messages
// ---------------------------------------------------------------------------

/**
 * Plain message templates supplied by the caller (the web viewer dictionary or
 * a channel adapter). `packages/db` intentionally does not import the viewer
 * i18n package. Defaults keep every existing caller byte-identical.
 */
export type RepeatableGroupMessages = {
  entryCount: (config: RepeatableGroupInputConfig) => string;
  question: (params: {
    fieldName: string;
    fieldDescription: string;
    entryCount: string;
    childLabels: string;
    example: string;
  }) => string;
  reprompt: (params: {
    error: string;
    entryCount: string;
    childLabels: string;
    example: string;
  }) => string;
  entriesForTranscript: (params: {
    entries: RepeatableGroupEntry[];
    config: RepeatableGroupInputConfig;
    getChildLabel: (child: RepeatableGroupChildField) => string;
  }) => string;
  validation: {
    required: string;
    phone: string;
    email: string;
    entriesList: string;
    emptyAnswer: string;
    minEntries: (count: number) => string;
    maxEntries: (count: number) => string;
    entryObject: string;
    unknownField: (name: string) => string;
    fieldRequired: (name: string) => string;
    fieldMustBeText: (name: string) => string;
    maxLength: (name: string, max: number) => string;
    lineNeedsValues: (params: {
      line: number;
      count: number;
      labels: string;
    }) => string;
    invalidGroup: string;
    entryPrefix: (index: number) => string;
  };
};

function pluralizeEntry(count: number) {
  return count === 1 ? "entry" : "entries";
}

export const DEFAULT_REPEATABLE_GROUP_MESSAGES: RepeatableGroupMessages = {
  entryCount: (config) =>
    config.minEntries === config.maxEntries
      ? `${config.minEntries} ${pluralizeEntry(config.minEntries)}`
      : `between ${config.minEntries} and ${config.maxEntries} entries`,
  question: ({
    fieldName,
    fieldDescription,
    entryCount,
    childLabels,
    example,
  }) =>
    `${fieldName}
${fieldDescription}

Reply with ${entryCount}, one entry per line. On each line, separate these values with commas: ${childLabels}.
Example:
${example}`,
  reprompt: ({ error, entryCount, childLabels, example }) =>
    `${error}

Please try again. Reply with ${entryCount}, one entry per line, with these values separated by commas: ${childLabels}.
Example:
${example}`,
  entriesForTranscript: ({ entries, config, getChildLabel }) =>
    entries
      .map((entry) =>
        config.childFields
          .map(
            (childField) =>
              `${getChildLabel(childField)}: ${entry[childField.name] ?? ""}`,
          )
          .join(", "),
      )
      .join("\n"),
  validation: {
    required: "This field is required",
    phone: "Enter a valid phone number",
    email: "Enter a valid email address",
    entriesList: "Group answers must be a list of entries",
    emptyAnswer: "Add at least one entry",
    minEntries: (count) => `Add at least ${count} ${pluralizeEntry(count)}`,
    maxEntries: (count) => `Add at most ${count} ${pluralizeEntry(count)}`,
    entryObject: "Each entry must be an object of child fields",
    unknownField: (name) => `Unknown field "${name}" in this entry`,
    fieldRequired: (name) => `${name} is required`,
    fieldMustBeText: (name) => `${name} must be text`,
    maxLength: (name, max) => `Keep ${name} under ${max} characters`,
    lineNeedsValues: ({ line, count, labels }) =>
      `Line ${line} needs ${count} ${
        count === 1 ? "value" : "values"
      } separated by commas (${labels})`,
    invalidGroup: "The group answer is invalid",
    entryPrefix: (index) => `Entry ${index + 1}: `,
  },
};

function getDisplayChildLabel(
  child: RepeatableGroupChildField,
  displayChildLabels?: Record<string, string>,
) {
  return displayChildLabels?.[child.name] ?? child.name;
}

// ---------------------------------------------------------------------------
// Entry validation
// ---------------------------------------------------------------------------

/** One submitted entry: child field name to raw string value. */
export type RepeatableGroupEntry = Record<string, string>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Returns the normalized child value, or null when the value is invalid. */
function normalizeChildValue(
  childField: RepeatableGroupChildField,
  value: string,
): string | null {
  switch (childField.inputType) {
    case "phone":
      if (isPhoneCountryCodeRequired(childField)) {
        return normalizeInternationalPhoneNumber(value);
      }
      return isValidPhoneNumber(value) ? value : null;
    case "email":
      return EMAIL_PATTERN.test(value) ? value : null;
    default:
      return value.length > 0 ? value : null;
  }
}

export type RepeatableGroupEntryError = {
  /** Zero-based row in the submitted entries array. */
  entryIndex?: number;
  /** Child field the error belongs to, when it is a per-value error. */
  childName?: string;
  message: string;
};

export type RepeatableGroupValidationResult =
  | { isValid: true; entries: RepeatableGroupEntry[] }
  | { isValid: false; errors: RepeatableGroupEntryError[] };

export function validateRepeatableGroupEntries(
  config: RepeatableGroupInputConfig,
  entries: unknown,
  messages: RepeatableGroupMessages = DEFAULT_REPEATABLE_GROUP_MESSAGES,
  displayChildLabels?: Record<string, string>,
): RepeatableGroupValidationResult {
  const errors: RepeatableGroupEntryError[] = [];

  if (!Array.isArray(entries)) {
    return {
      isValid: false,
      errors: [{ message: messages.validation.entriesList }],
    };
  }

  if (entries.length < config.minEntries) {
    errors.push({
      message: messages.validation.minEntries(config.minEntries),
    });
  }

  if (entries.length > config.maxEntries) {
    errors.push({
      message: messages.validation.maxEntries(config.maxEntries),
    });
  }

  const childNames = new Set(config.childFields.map((field) => field.name));
  const normalizedEntries: RepeatableGroupEntry[] = [];

  entries.forEach((entry, entryIndex) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push({
        entryIndex,
        message: messages.validation.entryObject,
      });
      return;
    }

    const record = entry as Record<string, unknown>;
    const normalizedEntry: RepeatableGroupEntry = {};

    for (const key of Object.keys(record)) {
      if (!childNames.has(key)) {
        errors.push({
          entryIndex,
          childName: key,
          message: messages.validation.unknownField(key),
        });
      }
    }

    for (const childField of config.childFields) {
      const rawValue = record[childField.name];
      const displayName = getDisplayChildLabel(childField, displayChildLabels);

      if (typeof rawValue !== "string") {
        errors.push({
          entryIndex,
          childName: childField.name,
          message:
            rawValue == null
              ? messages.validation.fieldRequired(displayName)
              : messages.validation.fieldMustBeText(displayName),
        });
        continue;
      }

      const value = rawValue.trim();

      if (value.length > REPEATABLE_GROUP_CHILD_VALUE_MAX_LENGTH) {
        errors.push({
          entryIndex,
          childName: childField.name,
          message: messages.validation.maxLength(
            displayName,
            REPEATABLE_GROUP_CHILD_VALUE_MAX_LENGTH,
          ),
        });
        continue;
      }

      const normalizedValue = normalizeChildValue(childField, value);
      if (normalizedValue === null) {
        const message =
          childField.inputType === "phone"
            ? messages.validation.phone
            : childField.inputType === "email"
              ? messages.validation.email
              : messages.validation.required;
        errors.push({
          entryIndex,
          childName: childField.name,
          message,
        });
        continue;
      }

      normalizedEntry[childField.name] = normalizedValue;
    }

    normalizedEntries.push(normalizedEntry);
  });

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return { isValid: true, entries: normalizedEntries };
}

/**
 * Response-level discriminator. Only the response's own snapshotted
 * configuration decides whether a value is a group value; the value shape is
 * never used as evidence. Returns null for every non-group field.
 */
export function getRepeatableGroupResponseEntries(
  value: string | null | undefined,
  fieldConfiguration: { inputType: string } | null | undefined,
): RepeatableGroupEntry[] | null {
  if (fieldConfiguration?.inputType !== "repeatableGroup") {
    return null;
  }

  return parseRepeatableGroupStoredValue(value) ?? [];
}

// ---------------------------------------------------------------------------
// Answer parsing (channels and web)
// ---------------------------------------------------------------------------

export type RepeatableGroupParseResult =
  | { isValid: true; entries: RepeatableGroupEntry[] }
  | { isValid: false; error: string };

/**
 * Parses a stored answer. The caller must decide whether the field is a group
 * from the response's snapshotted configuration; this helper only reads the
 * value shape once that decision is made.
 */
export function parseRepeatableGroupStoredValue(
  value: string | null | undefined,
): RepeatableGroupEntry[] | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;

    return parsed.flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return [];
      }

      return [
        Object.fromEntries(
          Object.entries(entry as Record<string, unknown>).map(([key, val]) => [
            key,
            val == null ? "" : String(val),
          ]),
        ),
      ];
    });
  } catch {
    return null;
  }
}

/**
 * Parses the answer a channel respondent typed. One entry per line, child
 * values separated by commas in the configured child-field order.
 *
 * A JSON array from the web client is accepted as-is and validated with the
 * same entry validator.
 */
export function parseRepeatableGroupAnswer(
  rawAnswer: string,
  config: RepeatableGroupInputConfig,
  options: {
    messages?: RepeatableGroupMessages;
    displayChildLabels?: Record<string, string>;
  } = {},
): RepeatableGroupParseResult {
  const messages = options.messages ?? DEFAULT_REPEATABLE_GROUP_MESSAGES;
  const displayChildLabels = options.displayChildLabels;
  const answer = rawAnswer.trim();

  if (!answer) {
    return {
      isValid: false,
      error: messages.validation.emptyAnswer,
    };
  }

  if (answer.startsWith("[")) {
    try {
      const parsed = JSON.parse(answer);
      const validation = validateRepeatableGroupEntries(
        config,
        parsed,
        messages,
        displayChildLabels,
      );
      if (!validation.isValid) {
        return {
          isValid: false,
          error: formatRepeatableGroupValidationError(
            validation.errors,
            messages,
          ),
        };
      }
      return { isValid: true, entries: validation.entries };
    } catch {
      // Not valid JSON; fall through and try the line format.
    }
  }

  const lines = answer
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const entries: RepeatableGroupEntry[] = [];
  const errors: RepeatableGroupEntryError[] = [];

  lines.forEach((line, lineIndex) => {
    const values = line.split(",").map((value) => value.trim());

    if (values.length !== config.childFields.length) {
      errors.push({
        entryIndex: lineIndex,
        message: messages.validation.lineNeedsValues({
          line: lineIndex + 1,
          count: config.childFields.length,
          labels: formatRepeatableGroupChildLabels(
            config,
            messages,
            displayChildLabels,
          ),
        }),
      });
      return;
    }

    entries.push(
      Object.fromEntries(
        config.childFields.map((childField, index) => [
          childField.name,
          values[index] ?? "",
        ]),
      ),
    );
  });

  if (errors.length > 0) {
    return {
      isValid: false,
      error: formatRepeatableGroupValidationError(errors, messages),
    };
  }

  const validation = validateRepeatableGroupEntries(
    config,
    entries,
    messages,
    displayChildLabels,
  );
  if (!validation.isValid) {
    return {
      isValid: false,
      error: formatRepeatableGroupValidationError(validation.errors, messages),
    };
  }

  return { isValid: true, entries: validation.entries };
}

function formatRepeatableGroupValidationError(
  errors: RepeatableGroupEntryError[],
  messages: RepeatableGroupMessages = DEFAULT_REPEATABLE_GROUP_MESSAGES,
) {
  const [firstError] = errors;
  if (!firstError) return messages.validation.invalidGroup;

  const prefix =
    firstError.entryIndex === undefined
      ? ""
      : messages.validation.entryPrefix(firstError.entryIndex);

  return `${prefix}${firstError.message}`;
}

// ---------------------------------------------------------------------------
// Channel and UI copy
// ---------------------------------------------------------------------------

export function formatRepeatableGroupChildLabels(
  config: RepeatableGroupInputConfig,
  _messages: RepeatableGroupMessages = DEFAULT_REPEATABLE_GROUP_MESSAGES,
  displayChildLabels?: Record<string, string>,
) {
  return config.childFields
    .map((field) => getDisplayChildLabel(field, displayChildLabels))
    .join(", ");
}

function getExampleValue(childField: RepeatableGroupChildField) {
  switch (childField.inputType) {
    case "phone":
      return "+91 98765 43210";
    case "email":
      return "alex@example.com";
    default:
      return "Alex";
  }
}

export function formatRepeatableGroupExample(
  config: RepeatableGroupInputConfig,
) {
  return config.childFields.map(getExampleValue).join(", ");
}

export function formatRepeatableGroupEntryCount(
  config: RepeatableGroupInputConfig,
  messages: RepeatableGroupMessages = DEFAULT_REPEATABLE_GROUP_MESSAGES,
) {
  return messages.entryCount(config);
}

/**
 * Human-readable transcript copy for a web answer that arrived as JSON.
 * Child data is kept so the conversation log remains useful.
 */
export function formatRepeatableGroupEntriesForTranscript(
  entries: RepeatableGroupEntry[],
  config: RepeatableGroupInputConfig,
  messages: RepeatableGroupMessages = DEFAULT_REPEATABLE_GROUP_MESSAGES,
  displayChildLabels?: Record<string, string>,
) {
  return messages.entriesForTranscript({
    entries,
    config,
    getChildLabel: (child) => getDisplayChildLabel(child, displayChildLabels),
  });
}

/**
 * Fixed instruction used for channel respondents (and stored in the
 * transcript). Web respondents see the structured quick-entry UI instead.
 */
export function formatRepeatableGroupQuestion(params: {
  fieldName: string;
  fieldDescription: string;
  config: RepeatableGroupInputConfig;
  messages?: RepeatableGroupMessages;
  displayChildLabels?: Record<string, string>;
}) {
  const { fieldName, fieldDescription, config } = params;
  const messages = params.messages ?? DEFAULT_REPEATABLE_GROUP_MESSAGES;

  return messages.question({
    fieldName,
    fieldDescription,
    entryCount: formatRepeatableGroupEntryCount(config, messages),
    childLabels: formatRepeatableGroupChildLabels(
      config,
      messages,
      params.displayChildLabels,
    ),
    example: formatRepeatableGroupExample(config),
  });
}

export function formatRepeatableGroupReprompt(params: {
  error: string;
  config: RepeatableGroupInputConfig;
  messages?: RepeatableGroupMessages;
  displayChildLabels?: Record<string, string>;
}) {
  const { error, config } = params;
  const messages = params.messages ?? DEFAULT_REPEATABLE_GROUP_MESSAGES;

  return messages.reprompt({
    error,
    entryCount: formatRepeatableGroupEntryCount(config, messages),
    childLabels: formatRepeatableGroupChildLabels(
      config,
      messages,
      params.displayChildLabels,
    ),
    example: formatRepeatableGroupExample(config),
  });
}
