import type { LLMAnalyticsMetadata } from "@convoform/analytics";
import { generateObject } from "ai";
import { z } from "zod/v4";
import { type AiCallOptions, runWithFallback } from "../byok/withFallback";
import type { GeneratedFormField } from "./generateFormFields";

export interface GenerateFormMetadataParams extends AiCallOptions {
  formContext: string;
  selectedFields: GeneratedFormField[];
  organizationName?: string;
  metadata?: LLMAnalyticsMetadata;
}

/**
 * Schema for form metadata generation output
 */
export const generateFormMetadataOutputSchema = z.object({
  formName: z
    .string()
    .min(1)
    .max(100)
    .describe("Optimized form name based on context and fields"),
  formDescription: z
    .string()
    .min(1)
    .max(500)
    .describe("Detailed form description"),
  welcomeScreenTitle: z
    .string()
    .min(1)
    .max(100)
    .describe("Welcome screen title"),
  welcomeScreenMessage: z
    .string()
    .min(1)
    .max(300)
    .describe(
      "Welcome screen message to users (max 280 characters one concise sentence)",
    ),
  endingMessage: z
    .string()
    .min(1)
    .max(300)
    .describe(
      "Message shown after form completion (max 280 characters one concise sentence)",
    ),
  estimatedCompletionTime: z
    .number()
    .describe("Estimated completion time in minutes"),
  tags: z.array(z.string()).describe("Relevant tags for the form"),
  reasoning: z.string().describe("Explanation of the generated metadata"),
});

export type GenerateFormMetadataOutput = z.infer<
  typeof generateFormMetadataOutputSchema
>;

/**
 * Generates form metadata (name, description, messages) based on context and selected fields
 * Uses OpenAI GPT-4o-mini with edge runtime compatibility
 */
export async function generateFormMetadata(params: GenerateFormMetadataParams) {
  try {
    return await runWithFallback(
      {
        useCase: "background",
        byok: params.byok,
        metadata: { ...params.metadata, actionType: "generateFormMetadata" },
        onByokFailure: params.onByokFailure,
        onModelAttempt: params.onModelAttempt,
      },
      ({ model }, limits) =>
        generateObject({
          model,
          temperature: 0.6,
          system: getGenerateFormMetadataSystemPrompt(params),
          prompt:
            "Generate comprehensive metadata that makes this form engaging and professional.",
          schema: generateFormMetadataOutputSchema,
          ...limits,
        }),
    );
  } catch (error) {
    // Edge-compatible error handling
    console.error("\n[AI Action error]: generateFormMetadata\n", error);
    throw error;
  }
}

/**
 * ==================================================================
 * ===================== Helper Functions ===========================
 * ==================================================================
 */

export function getGenerateFormMetadataSystemPrompt(
  params: GenerateFormMetadataParams,
): string {
  const fieldsDescription = params.selectedFields
    .map(
      (field, index) =>
        `${index + 1}. ${field.fieldName} (${field.fieldConfiguration.inputType}) - ${field.fieldDescription}`,
    )
    .join("\n");

  return `You are an expert copywriter creating engaging form experiences.

### FORM CONTEXT
${params.formContext}
${params.organizationName ? `Organization: ${params.organizationName}` : ""}

### FORM FIELDS
${fieldsDescription}

### YOUR TASK
Generate compelling metadata that encourages form completion while maintaining professionalism.

### CONTENT REQUIREMENTS

**formName** (<60 chars)
- Clear, immediately understandable
- Conveys purpose without jargon
- Specific and descriptive

**formDescription** (<200 chars)
- Explains purpose clearly
- Mentions target audience
- Includes important context

**welcomeScreenTitle**
- Warm and professional
- Sets the right tone

**welcomeScreenMessage** (strictly <280 chars, one concise sentence)
- Puts users at ease
- Sets clear expectations
- Mentions estimated time
- Addresses privacy if relevant

**endingMessage** (strictly <280 chars, one concise sentence)
- Thanks user for their time
- Explains next steps if applicable
- Provides contact info if relevant
- Leaves positive impression

**estimatedCompletionTime**
- Realistic estimate in minutes based on field complexity

**tags** (3-5 tags)
- Include: form type, industry, purpose
- Use common, searchable terms
- Avoid overly specific tags

**reasoning**
- Brief explanation of your choices

### TONE
Professional yet friendly throughout. Consider user motivation and perspective.`;
}
