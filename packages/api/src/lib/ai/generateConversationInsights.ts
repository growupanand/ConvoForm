import { type AiCallOptions, runWithFallback } from "@convoform/ai";
import type { LLMAnalyticsMetadata } from "@convoform/analytics";
import {
  type FormFieldResponses,
  type Transcript,
  conversationInsightsSchema,
  getLanguageInfo,
} from "@convoform/db/src/schema";
import { generateObject } from "ai";

/**
 * Analyzes conversation transcript and form data to generate insights.
 * Uses the same model as form submission (`CONVERSATION_MODEL` / `AI_API_KEY`).
 */
export async function generateConversationInsights(
  transcript: Transcript[],
  formFieldResponses: FormFieldResponses[],
  metadata?: LLMAnalyticsMetadata,
  options?: AiCallOptions & {
    isPartial?: boolean;
    /** Admin-facing output language; defaults to the form's default language. */
    outputLanguage?: string;
  },
) {
  // Format the conversation data
  const formattedTranscript = transcript
    .map((entry) => `${entry.role}: ${entry.content}`)
    .join("\n");

  // Extract form questions for context
  const formQuestions = formFieldResponses.map((field) => field.fieldName);

  const outputLanguage = getLanguageInfo(options?.outputLanguage ?? "");
  const languageInstruction =
    outputLanguage && outputLanguage.code !== "en"
      ? `\nWrite the TLDR in ${outputLanguage.name} (${outputLanguage.code}).`
      : "";

  // Use generateObject with our schema for structured output
  const result = await runWithFallback(
    {
      useCase: "background",
      byok: options?.byok,
      onModelAttempt: options?.onModelAttempt,
      onByokFailure: options?.onByokFailure,
      metadata: { ...metadata, actionType: "generateConversationInsights" },
    },
    ({ model }, limits) =>
      generateObject({
        model,
        ...limits,
        system:
          "You analyze conversations and provide structured insights about form submissions.",
        prompt: `
Analyze this conversation transcript between a user and an assistant for a form completion:

${formattedTranscript}

The form asked the following questions:
${formQuestions.join("\n")}

${
  options?.isPartial
    ? "This conversation was abandoned before the form was fully completed. Summarize only what was collected and make clear in the TLDR that the submission is incomplete."
    : "The form was completed successfully. Summarize the full conversation including all answers collected."
}

Generate insights about the conversation including a brief summary (TLDR) and any external queries outside the form questions.${languageInstruction}
`,
        schema: conversationInsightsSchema,
      }),
  );

  return {
    ...result.object,
    generatedAt: new Date(),
  };
}
