import { randomUUID } from "node:crypto";
import {
  TRANSLATE_FORM_CONTENT_MAX_CHARACTERS,
  TRANSLATE_FORM_CONTENT_MAX_STRINGS,
  translateFormContent,
} from "@convoform/ai";
import { eq } from "@convoform/db";
import {
  type Form,
  type FormField,
  type FormLanguageTranslation,
  type LanguageCode,
  applyTranslationsPatch,
  collectTranslatableStrings,
  createEmptyLanguageTranslation,
  formField,
  form as formTable,
  formTranslationsSchema,
  getTranslationStatus,
  languageCodeSchema,
  pruneTranslations,
  remapOptionTranslationKeys,
} from "@convoform/db/src/schema";
import { TRPCError } from "@trpc/server";
import {
  createOrganizationAiSession,
  findFormWithOrganizationAi,
} from "../../lib/aiCredentials/organizationAi";
import { formNotFoundError, formOrgWhere } from "../../lib/formAccess";
import type { ActionContext } from "../../types/actionContextType";

type OrgActionContext = ActionContext & {
  userId: string;
  orgId: string;
};

async function getOwnedFormWithFields(
  ctx: OrgActionContext,
  formId: string,
): Promise<{ formRow: Form; fields: FormField[] }> {
  const result = await ctx.db.query.form.findFirst({
    where: formOrgWhere(ctx, formId),
    with: { formFields: true },
  });

  if (!result) {
    throw formNotFoundError();
  }

  const { formFields, ...formRow } = result;
  return { formRow, fields: formFields };
}

function parseLanguage(value: string, fieldName: string): LanguageCode {
  const parsed = languageCodeSchema.safeParse(value);
  if (!parsed.success) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Unsupported ${fieldName}`,
    });
  }
  return parsed.data;
}

/**
 * Update the default language and the enabled additional languages.
 * Default language can only change while no extra language is enabled.
 */
export async function updateLanguageSettings(
  ctx: OrgActionContext,
  input: {
    formId: string;
    defaultLanguage: string;
    enabledLanguages: string[];
  },
) {
  const defaultLanguage = parseLanguage(input.defaultLanguage, "language");
  const enabledLanguages = [
    ...new Set(
      input.enabledLanguages.map((language) =>
        parseLanguage(language, "language"),
      ),
    ),
  ].filter((language) => language !== defaultLanguage);

  const { formRow, fields } = await getOwnedFormWithFields(ctx, input.formId);

  if (
    defaultLanguage !== formRow.defaultLanguage &&
    formRow.enabledLanguages.length > 0
  ) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Disable all additional languages before changing the default language",
    });
  }

  const newlyEnabled = enabledLanguages.filter(
    (language) => !formRow.enabledLanguages.includes(language),
  );

  return await ctx.db.transaction(async (tx) => {
    // Assign stable option ids before translation keys are created, so labels
    // can be renamed later without losing their translations.
    let fieldsWithOptionIds = fields;

    if (newlyEnabled.length > 0) {
      const nextFields: FormField[] = [];

      for (const field of fields) {
        const config = field.fieldConfiguration;
        if (config.inputType !== "multipleChoice") {
          nextFields.push(field);
          continue;
        }
        if (config.inputConfiguration.options.every((option) => option.id)) {
          nextFields.push(field);
          continue;
        }

        const fieldConfiguration = {
          ...config,
          inputConfiguration: {
            ...config.inputConfiguration,
            options: config.inputConfiguration.options.map((option) => ({
              ...option,
              id: option.id ?? randomUUID(),
            })),
          },
        };

        await tx
          .update(formField)
          .set({
            fieldConfiguration,
            updatedAt: new Date(),
          })
          .where(eq(formField.id, field.id));

        nextFields.push({ ...field, fieldConfiguration });
      }

      fieldsWithOptionIds = nextFields;
    }

    const translations = pruneTranslations(
      {
        ...formRow,
        defaultLanguage,
        enabledLanguages,
        translations: remapOptionTranslationKeys(
          formRow.translations,
          fieldsWithOptionIds,
          fields,
        ),
      },
      fieldsWithOptionIds,
    );

    for (const language of enabledLanguages) {
      translations[language] ??= createEmptyLanguageTranslation();
    }

    const parsedTranslations = formTranslationsSchema.parse(translations);

    const [updatedForm] = await tx
      .update(formTable)
      .set({
        defaultLanguage,
        enabledLanguages,
        translations: parsedTranslations,
        updatedAt: new Date(),
      })
      .where(formOrgWhere(ctx, input.formId))
      .returning();

    if (!updatedForm) {
      throw formNotFoundError();
    }

    return updatedForm;
  });
}

/**
 * Apply owner-edited translations for one enabled language.
 */
export async function updateTranslations(
  ctx: OrgActionContext,
  input: {
    formId: string;
    language: string;
    patch: Record<string, string | null | undefined>;
  },
) {
  const language = parseLanguage(input.language, "language");
  const { formRow, fields } = await getOwnedFormWithFields(ctx, input.formId);

  if (!formRow.enabledLanguages.includes(language)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This language is not enabled for the form",
    });
  }

  let block: FormLanguageTranslation;
  try {
    block = applyTranslationsPatch({
      form: formRow,
      fields,
      language,
      patch: input.patch,
    });
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: error instanceof Error ? error.message : "Invalid translation",
    });
  }

  const translations = formTranslationsSchema.parse({
    ...formRow.translations,
    [language]: block,
  });

  const [updatedForm] = await ctx.db
    .update(formTable)
    .set({ translations, updatedAt: new Date() })
    .where(formOrgWhere(ctx, input.formId))
    .returning();

  if (!updatedForm) {
    throw formNotFoundError();
  }

  return { translations: updatedForm.translations, languageBlock: block };
}

type TranslatableString = ReturnType<typeof collectTranslatableStrings>[number];

function chunkStrings(
  strings: TranslatableString[],
  maxStrings = TRANSLATE_FORM_CONTENT_MAX_STRINGS,
  maxCharacters = TRANSLATE_FORM_CONTENT_MAX_CHARACTERS,
): TranslatableString[][] {
  const chunks: TranslatableString[][] = [];
  let current: TranslatableString[] = [];
  let characters = 0;

  for (const string of strings) {
    const nextCharacters = characters + string.text.length;
    if (
      current.length > 0 &&
      (current.length >= maxStrings || nextCharacters > maxCharacters)
    ) {
      chunks.push(current);
      current = [];
      characters = 0;
    }

    current.push(string);
    characters += string.text.length;
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * Translate the form's content with the model. `missingAndOutdated` only fills
 * strings without a current translation; `all` overwrites manual edits too.
 */
export async function translateWithAI(
  ctx: OrgActionContext,
  input: {
    formId: string;
    language: string;
    mode: "missingAndOutdated" | "all";
  },
) {
  const language = parseLanguage(input.language, "language");
  const loaded = await findFormWithOrganizationAi((aiRelations) =>
    ctx.db.query.form.findFirst({
      where: formOrgWhere(ctx, input.formId),
      with: { formFields: true, ...aiRelations },
    }),
  );
  if (!loaded) {
    throw formNotFoundError();
  }

  const { formFields: fields, ...formRow } = loaded.form;
  const byok = createOrganizationAiSession(loaded.organizationAi, ctx);

  if (!formRow.enabledLanguages.includes(language)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This language is not enabled for the form",
    });
  }

  const allStrings = collectTranslatableStrings(formRow, fields);
  let stringsToTranslate = allStrings;

  if (input.mode === "missingAndOutdated") {
    const status = getTranslationStatus(formRow, fields, language);
    stringsToTranslate = allStrings.filter(
      (string) => status.byPath[string.path] !== "ok",
    );
  }

  if (stringsToTranslate.length === 0) {
    return {
      languageBlock:
        formRow.translations[language] ?? createEmptyLanguageTranslation(),
      translatedCount: 0,
    };
  }

  const patch: Record<string, string> = {};

  for (const chunk of chunkStrings(stringsToTranslate)) {
    const result = await translateFormContent({
      sourceLanguage: formRow.defaultLanguage,
      targetLanguage: language,
      strings: chunk.map((string) => ({
        key: string.path,
        text: string.text,
        context: string.context,
        maxLength: string.maxLength,
      })),
      metadata: {
        userId: ctx.userId,
        organizationId: ctx.orgId,
        actionType: "translateFormContent",
      },
      byok,
    });

    for (const translation of result.object.translations) {
      patch[translation.key] = translation.text;
    }
  }

  let block: FormLanguageTranslation;
  try {
    block = applyTranslationsPatch({
      form: formRow,
      fields,
      language,
      patch,
    });
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        error instanceof Error ? error.message : "Invalid AI translation",
    });
  }

  const translations = formTranslationsSchema.parse({
    ...formRow.translations,
    [language]: block,
  });

  const [updatedForm] = await ctx.db
    .update(formTable)
    .set({ translations, updatedAt: new Date() })
    .where(formOrgWhere(ctx, input.formId))
    .returning();

  if (!updatedForm) {
    throw formNotFoundError();
  }

  return {
    languageBlock: block,
    translatedCount: stringsToTranslate.length,
  };
}
