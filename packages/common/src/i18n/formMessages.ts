import type { ViewerTranslator } from ".";

/**
 * Structural copies of the db/ai message shapes. The common package does not
 * depend on db; callers pass these objects to db formatters whose parameter
 * types are structurally identical.
 */
export type RepeatableGroupMessagesShape = {
  entryCount: (config: {
    minEntries: number;
    maxEntries: number;
  }) => string;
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
    entries: Array<Record<string, string>>;
    config: { childFields: Array<{ name: string }> };
    getChildLabel: (child: { name: string }) => string;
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

export function createRepeatableGroupMessages(
  translator: ViewerTranslator,
): RepeatableGroupMessagesShape {
  const { t, tPlural } = translator;

  const entryCount = (config: { minEntries: number; maxEntries: number }) =>
    config.minEntries === config.maxEntries
      ? tPlural("group.entryCountExactly", config.minEntries)
      : t("group.entryCountBetween", {
          min: config.minEntries,
          max: config.maxEntries,
        });

  return {
    entryCount,
    question: ({
      fieldName,
      fieldDescription,
      entryCount: countLabel,
      childLabels,
      example,
    }) =>
      t("group.channelQuestion", {
        fieldName,
        fieldDescription,
        entryCount: countLabel,
        childLabels,
        example,
      }),
    reprompt: ({ error, entryCount: countLabel, childLabels, example }) =>
      t("group.channelReprompt", {
        error,
        entryCount: countLabel,
        childLabels,
        example,
      }),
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
      required: t("group.validation.required"),
      phone: t("group.validation.phone"),
      email: t("group.validation.email"),
      entriesList: t("group.validation.entriesList"),
      emptyAnswer: t("group.validation.emptyAnswer"),
      minEntries: (count) => tPlural("group.validation.minEntries", count),
      maxEntries: (count) => tPlural("group.validation.maxEntries", count),
      entryObject: t("group.validation.entryObject"),
      unknownField: (name) => t("group.validation.unknownField", { name }),
      fieldRequired: (name) => t("group.validation.fieldRequired", { name }),
      fieldMustBeText: (name) =>
        t("group.validation.fieldMustBeText", { name }),
      maxLength: (name, max) => t("group.validation.maxLength", { name, max }),
      lineNeedsValues: ({ line, count, labels }) =>
        tPlural("group.validation.lineNeedsValues", count, {
          line,
          labels,
        }),
      invalidGroup: t("group.validation.invalidGroup"),
      entryPrefix: (index) =>
        t("group.validation.entryPrefix", { number: index + 1 }),
    },
  };
}

export type VideoFieldMessagesShape = {
  channelQuestion: (params: {
    fieldName: string;
    fieldDescription: string;
    url: string;
  }) => string;
  reprompt: (error?: string) => string;
};

export function createVideoFieldMessages(
  translator: ViewerTranslator,
): VideoFieldMessagesShape {
  const { t } = translator;

  return {
    channelQuestion: ({ fieldName, fieldDescription, url }) =>
      t("video.channelQuestion", { fieldName, fieldDescription, url }),
    reprompt: (error) => (error?.trim() ? error : t("video.repromptDefault")),
  };
}

export type PhotoFieldMessagesShape = {
  channelQuestion: (params: {
    fieldName: string;
    fieldDescription: string;
    url: string;
  }) => string;
  reprompt: (error?: string) => string;
};

export function createPhotoFieldMessages(
  translator: ViewerTranslator,
): PhotoFieldMessagesShape {
  const { t } = translator;

  return {
    channelQuestion: ({ fieldName, fieldDescription, url }) =>
      t("photo.channelQuestion", { fieldName, fieldDescription, url }),
    reprompt: (error) => (error?.trim() ? error : t("photo.repromptDefault")),
  };
}

export type NumberFieldErrorCode =
  | "required"
  | "notANumber"
  | "wholeNumber"
  | "between"
  | "atLeast"
  | "atMost";

export type NumberFieldMessagesShape = {
  error: (
    code: NumberFieldErrorCode,
    params?: { min?: number; max?: number },
  ) => string;
  reprompt: (error?: string) => string;
};

export function createNumberFieldMessages(
  translator: ViewerTranslator,
): NumberFieldMessagesShape {
  const { t } = translator;

  return {
    error: (code, params = {}) => {
      switch (code) {
        case "required":
          return t("number.error.required");
        case "notANumber":
          return t("number.error.notANumber");
        case "wholeNumber":
          return t("number.error.wholeNumber");
        case "between":
          return t("number.error.between", {
            min: params.min ?? "",
            max: params.max ?? "",
          });
        case "atLeast":
          return t("number.error.atLeast", { min: params.min ?? "" });
        case "atMost":
          return t("number.error.atMost", { max: params.max ?? "" });
      }
    },
    reprompt: (error) =>
      error?.trim()
        ? t("number.reprompt", { error })
        : t("number.repromptDefault"),
  };
}
