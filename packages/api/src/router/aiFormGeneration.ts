import {
  type GenerateFormFieldsParams,
  type GenerateFormMetadataParams,
  type GeneratedFormField,
  generateFormFields,
  generateFormFieldsOutputSchema,
  generateFormMetadata,
  generateFormMetadataOutputSchema,
} from "@convoform/ai";
import {
  FEATURE_NAMES,
  PLAN_IDS,
  getAllTemplates,
  getPlanLimit,
} from "@convoform/common";
import { eq } from "@convoform/db";
import {
  form,
  formDesign,
  formField,
  formVersion,
} from "@convoform/db/src/schema";
import {
  DEFAULT_FORM_DESIGN,
  FORM_SECTIONS_ENUMS_VALUES,
} from "@convoform/db/src/schema/formDesigns/constants";
import { fieldConfigurationSchema } from "@convoform/db/src/schema/formFields/validation";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { z } from "zod/v4";
import {
  getOrganizationAiSession,
  isOrgUsingByok,
} from "../lib/aiCredentials/organizationAi";
import { getClientIp } from "../lib/clientIp";
import { PublicError } from "../lib/publicError";
import { authProtectedProcedure } from "../procedures/authProtectedProcedure";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { publicProcedure } from "../procedures/publicProcedure";
import { createTRPCRouter } from "../trpc";

/** The most fields one generation can return, whoever pays for the AI. */
const MAX_FIELDS_PER_GENERATION = 15;

const FREE_FIELDS_PER_GENERATION = getPlanLimit(
  PLAN_IDS.FREE,
  FEATURE_NAMES.AI_FORM_FIELDS_PER_GENERATION,
);

/**
 * Input schema for generating form fields
 */
const generateFieldsInputSchema = z.object({
  formContext: z
    .string()
    .min(50)
    .max(500)
    .describe("Description of what the form is for"),
  maxFields: z
    .number()
    .min(1)
    .max(MAX_FIELDS_PER_GENERATION)
    .optional()
    .describe("Maximum number of fields to generate"),
  templateType: z.string().max(100).optional().describe("Template type hint"),
});

/** Only what the metadata prompt reads, with a length for each value. */
const metadataFieldSchema = z
  .object({
    fieldName: z.string().max(300),
    fieldDescription: z.string().max(1_000),
    fieldConfiguration: z.object({ inputType: z.string().max(50) }).loose(),
  })
  .transform((field) => field as GeneratedFormField);

/**
 * Input schema for creating form from generated fields
 */
const createFormFromFieldsInputSchema = z.object({
  formName: z.string().min(1).max(300),
  formDescription: z.string().min(1).max(5_000),
  welcomeScreenTitle: z.string().min(1).max(500),
  welcomeScreenMessage: z.string().min(1).max(5_000),
  endingMessage: z.string().max(5_000),
  selectedFields: z
    .array(
      z.object({
        fieldName: z.string().min(1).max(300),
        fieldDescription: z.string().min(1).max(5_000),
        fieldConfiguration: fieldConfigurationSchema,
      }),
    )
    .min(1)
    .max(MAX_FIELDS_PER_GENERATION),
});

// Form templates are now imported from @convoform/common

/**
 * AI Form Generation Router
 * Handles form field generation and form creation with usage limits
 */
export const aiFormGenerationRouter = createTRPCRouter({
  /**
   * Generate form fields based on context (Public endpoint for demos)
   */
  generateFields: publicProcedure
    .input(generateFieldsInputSchema)
    .output(generateFormFieldsOutputSchema)
    .mutation(async ({ input, ctx }) => {
      // Public demo endpoint: rate-limit by caller IP so it cannot be used to
      // burn AI quota anonymously.
      await enforceRateLimit.AI_PUBLIC_FORM_GENERATION(getClientIp(ctx));

      // Apply default free tier limits for public usage
      const maxFields = Math.min(
        input.maxFields ?? FREE_FIELDS_PER_GENERATION,
        FREE_FIELDS_PER_GENERATION,
      );

      const params: GenerateFormFieldsParams = {
        formContext: input.formContext,
        maxFields,
        templateType: input.templateType,
      };

      try {
        const result = await generateFormFields(params);
        return result.object;
      } catch (error) {
        console.error("Error generating form fields:", error);
        throw new PublicError(
          "Failed to generate form fields. Please try again with a different description.",
        );
      }
    }),

  /**
   * Generate form fields with user-specific limits (Protected endpoint)
   */
  generateFieldsProtected: orgPermissionProcedure({ form: ["create"] })
    .input(generateFieldsInputSchema)
    .output(generateFormFieldsOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const byok = await getOrganizationAiSession(ctx.auth.orgId, ctx);
      const isUsingOwnKey = isOrgUsingByok(byok);
      if (!isUsingOwnKey) {
        await enforceRateLimit.AI_PROTECTED_SESSION(ctx.userId);
      }

      const fieldLimit = isUsingOwnKey
        ? MAX_FIELDS_PER_GENERATION
        : FREE_FIELDS_PER_GENERATION;
      const maxFields = Math.min(input.maxFields ?? fieldLimit, fieldLimit);

      const params: GenerateFormFieldsParams = {
        formContext: input.formContext,
        maxFields,
        templateType: input.templateType,
        metadata: {
          userId: ctx.userId,
          organizationId: ctx.auth.orgId ?? undefined,
          actionType: "generateFormFields",
        },
        byok,
      };

      try {
        const result = await generateFormFields(params);
        return result.object;
      } catch (error) {
        console.error("Error generating form fields:", error);
        throw new PublicError(
          "Failed to generate form fields. Please try again with a different description.",
        );
      }
    }),

  /**
   * Generate form metadata based on selected fields
   */
  generateMetadata: orgPermissionProcedure({ form: ["create"] })
    .input(
      z.object({
        formContext: z.string().min(1).max(500),
        selectedFields: z
          .array(metadataFieldSchema)
          .min(1)
          .max(MAX_FIELDS_PER_GENERATION),
        organizationName: z.string().max(200).optional(),
      }),
    )
    .output(generateFormMetadataOutputSchema)
    .mutation(async ({ input, ctx }) => {
      const byok = await getOrganizationAiSession(ctx.auth.orgId, ctx);
      if (!isOrgUsingByok(byok)) {
        await enforceRateLimit.AI_PROTECTED_SESSION(ctx.userId);
      }

      const params: GenerateFormMetadataParams = {
        formContext: input.formContext,
        selectedFields: input.selectedFields,
        organizationName: input.organizationName,
        metadata: {
          userId: ctx.userId,
          organizationId: ctx.auth.orgId ?? undefined,
          actionType: "generateFormMetadata",
        },
        byok,
      };

      try {
        const result = await generateFormMetadata(params);
        return result.object;
      } catch (error) {
        console.error("Error generating form metadata:", error);
        throw new PublicError(
          "Failed to generate form metadata. Please try again.",
        );
      }
    }),

  /**
   * Create a complete form from generated fields and metadata
   */
  createFormFromFields: orgPermissionProcedure({ form: ["create"] })
    .input(createFormFromFieldsInputSchema)
    .mutation(async ({ input, ctx }) => {
      const byok = await getOrganizationAiSession(ctx.orgId, ctx);
      if (!isOrgUsingByok(byok)) {
        await enforceRateLimit.CORE_CREATE(ctx.userId);
      }

      const organizationId = ctx.orgId;

      // Create new form
      const [savedForm] = await ctx.db
        .insert(form)
        .values({
          userId: ctx.userId,
          organizationId,
          name: input.formName,
          overview: input.formDescription,
          welcomeScreenCTALabel: "Start Form",
          welcomeScreenTitle: input.welcomeScreenTitle,
          welcomeScreenMessage: input.welcomeScreenMessage,
          isAIGenerated: true,
          isPublished: true,
          customEndScreenMessage: input.endingMessage,
          showCustomEndScreenMessage: input.endingMessage.trim() !== "",
        })
        .returning();

      if (!savedForm) {
        throw new PublicError("Failed to create form");
      }

      await ctx.analytics.track("form:create", {
        distinctId: ctx.userId,
        properties: {
          ...savedForm,
          generatedWithAI: true,
        },
        groups: {
          organization: savedForm.organizationId,
        },
      });

      // Create form fields
      const formFieldsData = input.selectedFields.map((field) => ({
        fieldName: field.fieldName,
        fieldDescription: field.fieldDescription,
        fieldConfiguration: field.fieldConfiguration,
        formId: savedForm.id,
      }));

      const savedFormFields = await ctx.db
        .insert(formField)
        .values(formFieldsData)
        .returning();

      if (!savedFormFields) {
        throw new PublicError("Failed to create form fields");
      }

      // Track field creation
      for (const field of savedFormFields) {
        await ctx.analytics.track("formField:create", {
          distinctId: ctx.userId,
          properties: {
            ...field,
            generatedWithAI: true,
          },
          groups: {
            organization: savedForm.organizationId,
          },
        });
      }

      // Set form fields order
      const formFieldsOrders = savedFormFields.map((field) => field.id);
      await ctx.db
        .update(form)
        .set({ formFieldsOrders })
        .where(eq(form.id, savedForm.id));

      // Create form design configuration before the first snapshot so the
      // published version includes each screen's design.
      const savedFormDesigns = FORM_SECTIONS_ENUMS_VALUES.map((screenType) => ({
        formId: savedForm.id,
        organizationId,
        screenType,
        ...DEFAULT_FORM_DESIGN,
        theme: null,
      }));

      await ctx.db.insert(formDesign).values(savedFormDesigns);

      // AI-created forms start open, so publish their first version now.
      const snapshot = buildFormVersionSnapshot(
        { ...savedForm, formFieldsOrders },
        savedFormFields,
        savedFormDesigns,
      );
      await ctx.db.insert(formVersion).values({
        formId: savedForm.id,
        versionNumber: 1,
        publishedAt: savedForm.publishedAt ?? new Date(),
        publishedBy: ctx.userId,
        snapshot,
        snapshotHash: hashFormVersionSnapshot(snapshot),
      });

      return {
        success: true,
        form: {
          ...savedForm,
          formFields: savedFormFields,
        },
      };
    }),

  /**
   * Get available form templates
   */
  getTemplates: publicProcedure.query(() => {
    return getAllTemplates();
  }),

  /**
   * Get the organization's AI generation limits (without usage tracking for
   * now). A limit of -1 means that the organization has no limit.
   */
  getUsageLimits: authProtectedProcedure.query(async ({ ctx }) => {
    const isUsingOwnKey = isOrgUsingByok(
      await getOrganizationAiSession(ctx.auth.orgId, ctx),
    );

    return {
      fieldsPerGeneration: {
        limit: isUsingOwnKey ? -1 : FREE_FIELDS_PER_GENERATION,
      },
      generationsPerMonth: {
        limit: isUsingOwnKey
          ? -1
          : getPlanLimit(
              PLAN_IDS.FREE,
              FEATURE_NAMES.AI_FORM_GENERATIONS_PER_MONTH,
            ),
      },
      planId: PLAN_IDS.FREE, // TODO: Get from user's actual plan
    };
  }),
});
