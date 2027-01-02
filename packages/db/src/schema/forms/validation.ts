import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { insertFormFieldSchema } from "../formFields";
import {
  ANSWER_CHECK_PROVIDERS,
  DEFAULT_ANSWER_CHECK_PROVIDER,
  form,
} from "./form";
import { hiddenFieldsSchema } from "./hiddenFields";
import {
  DEFAULT_FORM_LABEL_SETTINGS,
  formLabelSettingsSchema,
} from "./labelSettings";
import { DEFAULT_LANGUAGE, languageCodeSchema } from "./languages";
import { DEFAULT_FORM_TONE, formToneInputSchema, formToneSchema } from "./tone";
import {
  EMPTY_FORM_TRANSLATIONS,
  formTranslationsSchema,
} from "./translations";

/** A link a respondent can click. Other schemes could run code or open apps. */
export const httpUrlSchema = z.url({ protocol: /^https?$/ });

export const insertFormSchema = createInsertSchema(form, {
  welcomeScreenTitle: z.string().min(1, "Enter a title"),
  welcomeScreenCTALabel: z.string().min(1, "Enter the button text"),
  welcomeScreenMessage: z.string().min(1, "Enter a message"),
  name: z.string().min(1),
  overview: z.string().min(1),
  formFieldsOrders: z.string().array(),
  hiddenFields: hiddenFieldsSchema.default([]),
  endScreenCTAUrl: httpUrlSchema.nullable().optional(),
  createdAt: z.coerce.date().nullable().optional(),
  updatedAt: z.coerce.date().nullable().optional(),
  labelSettings: formLabelSettingsSchema.default(DEFAULT_FORM_LABEL_SETTINGS),
}).extend({
  tone: formToneInputSchema.default(DEFAULT_FORM_TONE),
  defaultLanguage: languageCodeSchema.default(DEFAULT_LANGUAGE),
  enabledLanguages: languageCodeSchema.array().default([]),
  translations: formTranslationsSchema.default(EMPTY_FORM_TRANSLATIONS),
});
export const selectFormSchema = createSelectSchema(form, {
  formFieldsOrders: z.string().array(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  publishedAt: z.coerce.date().nullable(),
}).extend({
  // Old clients may not send this field yet; default to the DB default.
  answerCheckProvider: z
    .enum(ANSWER_CHECK_PROVIDERS)
    .default(DEFAULT_ANSWER_CHECK_PROVIDER),
  hiddenFields: hiddenFieldsSchema.default([]),
  labelSettings: formLabelSettingsSchema.default(DEFAULT_FORM_LABEL_SETTINGS),
  // Old stored form-version snapshots predate tone and languages. Defaulting
  // keeps them parseable without rewriting history.
  tone: formToneSchema.default(DEFAULT_FORM_TONE),
  defaultLanguage: languageCodeSchema.default(DEFAULT_LANGUAGE),
  enabledLanguages: languageCodeSchema.array().default([]),
  translations: formTranslationsSchema.default(EMPTY_FORM_TRANSLATIONS),
});

export const newFormSchema = insertFormSchema
  .omit({ userId: true, organizationId: true })
  .extend({
    formFields: insertFormFieldSchema.omit({ formId: true }).array().min(1),
    labelSettings: formLabelSettingsSchema.optional(),
  });

export const updateFormSchema = newFormSchema.extend({
  id: z.string().min(1),
  formFieldsOrders: z.string().array().min(1),
});

export const patchFormSchema = newFormSchema
  .partial()
  .omit({
    createdAt: true,
    updatedAt: true,
    // Language settings have dedicated procedures that validate shape,
    // enabled-language membership and translation keys.
    defaultLanguage: true,
    enabledLanguages: true,
    translations: true,
  })
  .extend({
    id: z.string().min(1),
    // Tone is optional on partial updates so unrelated patches (for example
    // hidden fields) never inject the default tone and wipe a custom voice.
    tone: formToneInputSchema.optional(),
  });

export const aiGeneratedFormSchema = newFormSchema;
/**
 * Checks a saved form before it is shown. Older forms can hold another kind of
 * link. They still open, and the end screen leaves that link out.
 */
export const formSubmissionSchema = updateFormSchema.extend({
  endScreenCTAUrl: z.string().nullable().optional(),
});
export const generateFormSchema = z.object({
  formOverview: z.string().min(100).max(500),
});

export type Form = z.infer<typeof selectFormSchema>;
export type NewForm = z.infer<typeof newFormSchema>;

export const formWithFormFieldsSchema = selectFormSchema.extend({
  formFields: insertFormFieldSchema.array().min(1),
});

export type FormWithFormFields = z.infer<typeof formWithFormFieldsSchema>;
