import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { selectFormFieldSchema } from "../formFields";
import { selectFormSchema } from "../forms";
import { languageCodeSchema } from "../forms/languages";
import { conversation } from "./conversation";
import {
  conversationLabelsSchema,
  userSentimentEnum,
  userToneEnum,
} from "./conversationLabels";
import { MAX_TRACKING_PARAM_VALUE_LENGTH } from "./trackingParams";

// =============================================================
// ============== Conversation METADATA ========================

// Reference: next/dist/server/web/spec-extension/user-agent.d.ts
export const userAgentSchema = z
  .object({
    isBot: z.boolean().optional(),
    ua: z.string().optional(),
    browser: z
      .object({
        name: z.string().optional(),
        version: z.string().optional(),
        major: z.string().optional(),
      })
      .optional(),
    device: z
      .object({
        model: z.string().optional(),
        type: z.string().optional(),
        vendor: z.string().optional(),
      })
      .optional(),
    engine: z
      .object({
        name: z.string().optional(),
        version: z.string().optional(),
      })
      .optional(),
    os: z
      .object({
        name: z.string().optional(),
        version: z.string().optional(),
      })
      .optional(),
    cpu: z
      .object({
        architecture: z.string().optional(),
      })
      .optional(),
  })
  .partial();

// // Reference: @vercel/functions/headers.d.ts
export const geoDetailsSchema = z
  .object({
    city: z.string().optional(),
    country: z.string().optional(),
    flag: z.string().optional(),
    region: z.string().optional(),
    countryRegion: z.string().optional(),
    latitude: z.string().optional(),
    longitude: z.string().optional(),
    postalCode: z.string().optional(),
  })
  .partial();

// Define the insights schema. Tone and sentiment are no longer generated here;
// they come from the labelling step (see `conversationLabelsSchema`).
export const conversationInsightsSchema = z.object({
  tldr: z
    .string()
    .min(1)
    .describe("A brief summary of the entire conversation (max 2 sentences)"),
  externalQueries: z
    .array(z.string())
    .describe(
      "Questions the user asked not directly related to form questions",
    ),
});

export const storedConversationInsightsSchema =
  conversationInsightsSchema.extend({
    generatedAt: z.coerce.date(),
    isPartial: z.boolean().optional(),
    completionStatus: z.enum(["completed", "abandoned"]).optional(),
    // Legacy fields written by the old LLM insights call. Kept optional so
    // existing conversations still parse and keep showing their tone/sentiment.
    userTone: userToneEnum.optional(),
    userSentiment: userSentimentEnum.optional(),
  });

export type StoredConversationInsights = z.infer<
  typeof storedConversationInsightsSchema
>;

export const respondentMetadataSchema = z
  .object({
    userAgent: userAgentSchema.optional(),
    geoDetails: geoDetailsSchema.optional(),
    submittedAt: z.coerce.date().optional(),
    ipAddress: z.string().optional(),
    insights: storedConversationInsightsSchema.optional(),
    labels: conversationLabelsSchema.optional(),
    channel: z.record(z.string(), z.unknown()).optional(),
    /**
     * URL parameters declared on the form and captured when the respondent
     * started the conversation. These are respondent-editable attribution
     * hints, not trusted identity.
     */
    trackingParams: z
      .record(z.string(), z.string().max(MAX_TRACKING_PARAM_VALUE_LENGTH))
      .optional(),
    isOwnerPreview: z.boolean().optional(),
    /** Set when a ConvoForm employee tests a form; analytics can exclude it. */
    isUserEmployee: z.boolean().optional(),
    /**
     * Set by the server when the organization has its own AI key for chat, but
     * ConvoForm's default model answered because that key did not work.
     */
    usedDefaultModel: z.boolean().optional(),
    /** The language the respondent is currently filling the form in. */
    language: languageCodeSchema.optional(),
  })
  .partial();

export type RespondentMetadata = z.infer<typeof respondentMetadataSchema>;

// =============================================================
// ============ Conversation collected information/transcript =============================

export const formFieldResponsesSchema = selectFormFieldSchema
  .pick({
    fieldName: true,
    fieldDescription: true,
    fieldConfiguration: true,
    id: true,
  })
  .extend({
    fieldValue: z.string().min(1).nullable(),
  });
export type FormFieldResponses = z.infer<typeof formFieldResponsesSchema>;

export const collectedFilledDataSchema = formFieldResponsesSchema
  .omit({ fieldValue: true })
  .extend({
    fieldValue: z.string().min(1),
  });

export type CollectedFilledData = z.infer<typeof collectedFilledDataSchema>;

export const transcriptSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  fieldName: z.string().optional(),
  /**
   * The language this message was written/asked in. Missing on transcript
   * entries written before multi-language forms.
   */
  language: z.string().max(10).optional(),
  /**
   * Set when the answer sufficiency check asked for a follow-up instead of
   * extracting this reply. Used to cap repeated follow-ups per field.
   */
  answerCheck: z.enum(["insufficient"]).optional(),
  /** Set when this reply was not accepted and the question was asked again. */
  needsFollowUp: z.boolean().optional(),
});

export type Transcript = z.infer<typeof transcriptSchema>;

// =============================================================
// ============ Conversation =============================

export const insertConversationSchema = createInsertSchema(conversation, {
  transcript: transcriptSchema.array(),
  formFieldResponses: formFieldResponsesSchema.array().min(1),
  name: z.string().min(1),
  formOverview: z.string().min(1),
  finishedAt: z.coerce.date().nullable().optional(),
  metaData: respondentMetadataSchema.optional(),
}).extend({
  // Conversations created before versioning keep NULL.
  formVersionId: z.string().min(1).nullable().optional(),
});
export const selectConversationSchema = createSelectSchema(conversation, {
  transcript: transcriptSchema.array(),
  formFieldResponses: formFieldResponsesSchema.array().min(1),
  isInProgress: z.boolean(),
  metaData: respondentMetadataSchema,
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export const updateConversationSchema = insertConversationSchema.extend({
  id: z.string().min(1),
  transcript: transcriptSchema.array().min(1),
  isInProgress: z.boolean(),
  finishedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date().nullable().optional(),
  updatedAt: z.coerce.date().nullable().optional(),
});

export const patchConversationSchema = insertConversationSchema
  .partial()
  .extend({
    id: z.string().min(1),
    finishedAt: z.coerce.date().nullable().optional(),
    createdAt: z.coerce.date().nullable().optional(),
    updatedAt: z.coerce.date().nullable().optional(),
  });
export type PatchConversation = z.infer<typeof patchConversationSchema>;

export type Conversation = z.infer<typeof selectConversationSchema>;

// =============================================================
// ========== Open AI flow related =============================

export const extraStreamDataSchema = z
  .object({
    conversationId: z.string().min(1),
    formFieldResponses: formFieldResponsesSchema.array().min(1),
    currentField: formFieldResponsesSchema,
    isFormSubmissionFinished: z.boolean(),
    conversationName: z.string().min(1),
  })
  .partial();

export type ExtraStreamData = z.infer<typeof extraStreamDataSchema>;

export const createConversationSchema = selectFormSchema
  .pick({
    id: true,
    organizationId: true,
    overview: true,
  })
  .extend({
    formFields: selectFormFieldSchema
      .pick({
        id: true,
        fieldName: true,
        fieldDescription: true,
        fieldConfiguration: true,
      })
      .array()
      .min(1),
  });

export type CreateConversation = z.infer<typeof createConversationSchema>;

// ======================================================
// ---------------- CONVERSATION SERVICE ----------------
// ======================================================

export const coreConversationSchema = selectConversationSchema.extend({
  form: selectFormSchema,
});

export type CoreConversation = z.infer<typeof coreConversationSchema>;
