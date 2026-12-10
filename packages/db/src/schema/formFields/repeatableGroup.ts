import { z } from "zod/v4";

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
});

export type RepeatableGroupChildField = z.infer<
  typeof repeatableGroupChildFieldSchema
>;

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
  { name: "Phone", inputType: "phone" },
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
// Entry validation
// ---------------------------------------------------------------------------

/** One submitted entry: child field name to raw string value. */
export type RepeatableGroupEntry = Record<string, string>;

type ChildValidation = {
  isValid: (value: string) => boolean;
  message: string;
};

const PHONE_PATTERN = /^\+?\d[\d\s\-().]{5,19}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const CHILD_VALIDATION: Record<RepeatableGroupChildInputType, ChildValidation> =
  {
    text: {
      isValid: (value) => value.trim().length > 0,
      message: "This field is required",
    },
    phone: {
      isValid: (value) => PHONE_PATTERN.test(value.trim()),
      message: "Enter a valid phone number",
    },
    email: {
      isValid: (value) => EMAIL_PATTERN.test(value.trim()),
      message: "Enter a valid email address",
    },
  };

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
): RepeatableGroupValidationResult {
  const errors: RepeatableGroupEntryError[] = [];

  if (!Array.isArray(entries)) {
    return {
      isValid: false,
      errors: [{ message: "Group answers must be a list of entries" }],
    };
  }

  if (entries.length < config.minEntries) {
    errors.push({
      message:
        config.minEntries === 1
          ? "Add at least 1 entry"
          : `Add at least ${config.minEntries} entries`,
    });
  }

  if (entries.length > config.maxEntries) {
    errors.push({
      message: `Add at most ${config.maxEntries} ${
        config.maxEntries === 1 ? "entry" : "entries"
      }`,
    });
  }

  const childNames = new Set(config.childFields.map((field) => field.name));
  const normalizedEntries: RepeatableGroupEntry[] = [];

  entries.forEach((entry, entryIndex) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push({
        entryIndex,
        message: "Each entry must be an object of child fields",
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
          message: `Unknown field "${key}" in this entry`,
        });
      }
    }

    for (const childField of config.childFields) {
      const rawValue = record[childField.name];

      if (typeof rawValue !== "string") {
        errors.push({
          entryIndex,
          childName: childField.name,
          message:
            rawValue == null
              ? `${childField.name} is required`
              : `${childField.name} must be text`,
        });
        continue;
      }

      const value = rawValue.trim();

      if (value.length > REPEATABLE_GROUP_CHILD_VALUE_MAX_LENGTH) {
        errors.push({
          entryIndex,
          childName: childField.name,
          message: `Keep ${childField.name} under ${REPEATABLE_GROUP_CHILD_VALUE_MAX_LENGTH} characters`,
        });
        continue;
      }

      if (!CHILD_VALIDATION[childField.inputType].isValid(value)) {
        errors.push({
          entryIndex,
          childName: childField.name,
          message: CHILD_VALIDATION[childField.inputType].message,
        });
        continue;
      }

      normalizedEntry[childField.name] = value;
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
): RepeatableGroupParseResult {
  const answer = rawAnswer.trim();

  if (!answer) {
    return { isValid: false, error: "Add at least one entry" };
  }

  if (answer.startsWith("[")) {
    try {
      const parsed = JSON.parse(answer);
      const validation = validateRepeatableGroupEntries(config, parsed);
      if (!validation.isValid) {
        return {
          isValid: false,
          error: formatRepeatableGroupValidationError(validation.errors),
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
        message: `Line ${lineIndex + 1} needs ${config.childFields.length} ${
          config.childFields.length === 1 ? "value" : "values"
        } separated by commas (${formatRepeatableGroupChildLabels(config)})`,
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
      error: formatRepeatableGroupValidationError(errors),
    };
  }

  const validation = validateRepeatableGroupEntries(config, entries);
  if (!validation.isValid) {
    return {
      isValid: false,
      error: formatRepeatableGroupValidationError(validation.errors),
    };
  }

  return { isValid: true, entries: validation.entries };
}

function formatRepeatableGroupValidationError(
  errors: RepeatableGroupEntryError[],
) {
  const [firstError] = errors;
  if (!firstError) return "The group answer is invalid";

  const prefix =
    firstError.entryIndex === undefined
      ? ""
      : `Entry ${firstError.entryIndex + 1}: `;

  return `${prefix}${firstError.message}`;
}

// ---------------------------------------------------------------------------
// Channel and UI copy
// ---------------------------------------------------------------------------

export function formatRepeatableGroupChildLabels(
  config: RepeatableGroupInputConfig,
) {
  return config.childFields.map((field) => field.name).join(", ");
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
) {
  return config.minEntries === config.maxEntries
    ? `${config.minEntries} ${config.minEntries === 1 ? "entry" : "entries"}`
    : `between ${config.minEntries} and ${config.maxEntries} entries`;
}

/**
 * Human-readable transcript copy for a web answer that arrived as JSON.
 * Child data is kept so the conversation log remains useful.
 */
export function formatRepeatableGroupEntriesForTranscript(
  entries: RepeatableGroupEntry[],
  config: RepeatableGroupInputConfig,
) {
  return entries
    .map((entry) =>
      config.childFields
        .map(
          (childField) => `${childField.name}: ${entry[childField.name] ?? ""}`,
        )
        .join(", "),
    )
    .join("\n");
}

/**
 * Fixed instruction used for channel respondents (and stored in the
 * transcript). Web respondents see the structured quick-entry UI instead.
 */
export function formatRepeatableGroupQuestion(params: {
  fieldName: string;
  fieldDescription: string;
  config: RepeatableGroupInputConfig;
}) {
  const { fieldName, fieldDescription, config } = params;

  return `${fieldName}
${fieldDescription}

Reply with ${formatRepeatableGroupEntryCount(config)}, one entry per line. On each line, separate these values with commas: ${formatRepeatableGroupChildLabels(config)}.
Example:
${formatRepeatableGroupExample(config)}`;
}

export function formatRepeatableGroupReprompt(params: {
  error: string;
  config: RepeatableGroupInputConfig;
}) {
  const { error, config } = params;

  return `${error}

Please try again. Reply with ${formatRepeatableGroupEntryCount(config)}, one entry per line, with these values separated by commas: ${formatRepeatableGroupChildLabels(config)}.
Example:
${formatRepeatableGroupExample(config)}`;
}
