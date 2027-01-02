import type { LLMAnalyticsMetadata } from "@convoform/analytics";
import type {
  FormFieldResponses,
  FormTone,
  Transcript,
} from "@convoform/db/src/schema";
import { getLanguageInfo } from "@convoform/db/src/schema";
import { getLogger } from "@convoform/logger";
import type { EdgeTracer } from "@convoform/tracing";
import {
  type LanguageModel,
  type StreamTextOnFinishCallback,
  type ToolSet,
  streamText,
} from "ai";
import { type AiCallOptions, createStreamModel } from "../byok/withFallback";
import {
  buildCollectedFieldsContextPrompt,
  buildConversationContextPrompt,
} from "../prompts/promptHelpers";
import { buildToneOfVoicePrompt } from "../prompts/tonePrompt";

export interface StreamFieldQuestionParams extends AiCallOptions {
  formOverview: string;
  transcript: Transcript[];
  formFieldResponses: FormFieldResponses[];
  currentField: FormFieldResponses;
  isFirstQuestion?: boolean;
  /** The language the respondent is filling the form in. */
  language?: string;
  /** The form's default language; no directive is added for this language. */
  defaultLanguage?: string;
  /** Form-level tone of voice for respondent-facing wording. */
  tone?: FormTone | null;
  metadata?: LLMAnalyticsMetadata;
  model?: LanguageModel;
  tracer?: EdgeTracer;
  /**
   * `streamText` never throws on provider errors, it only ends the text stream.
   * Called with the error (or the abort reason) so callers can report it.
   */
  onStreamError?: (error: unknown) => void;
}

const QUESTION_TIMEOUT_MS = 30_000;

/**
 * Uses AI SDK V5 for edge runtime compatibility
 */
export function streamFieldQuestion(
  params: StreamFieldQuestionParams,
  onFinish?: StreamTextOnFinishCallback<ToolSet> | undefined,
) {
  const { tracer } = params;

  const spanAttributes = {
    field_id: params.currentField.id,
    field_name: params.currentField.fieldName,
    field_type: params.currentField.fieldConfiguration.inputType,
    ai_is_first_question: params.isFirstQuestion ?? false,
  };

  const context = {
    ...(params.metadata || {}),
    fieldId: params.currentField.id,
    fieldName: params.currentField.fieldName,
    fieldType: params.currentField.fieldConfiguration.inputType,
    isFirstQuestion: params.isFirstQuestion,
    actionType: "generateFieldQuestion",
  } as const;
  const logger = getLogger().withContext(context);
  const streamSpan = tracer?.startSpan("stream_question", spanAttributes);

  let firstTokenReceived = false;

  try {
    // Wrap onFinish to include tracing
    const wrappedOnFinish: StreamTextOnFinishCallback<ToolSet> | undefined =
      onFinish
        ? async (event) => {
            // The question can repeat earlier answers, so only its size is kept.
            streamSpan?.setAttribute("question_length", event.text.length);
            streamSpan?.setAttribute("finish_reason", event.finishReason);

            // Token usage
            if (event.usage) {
              streamSpan?.setAttributes({
                input_tokens: event.usage.inputTokens || 0,
                output_tokens: event.usage.outputTokens || 0,
                total_tokens:
                  (event.usage.inputTokens || 0) +
                  (event.usage.outputTokens || 0),
              });
            }

            streamSpan?.end();

            await onFinish(event);
          }
        : undefined;

    const abortSignal = AbortSignal.timeout(QUESTION_TIMEOUT_MS);

    const { model, maxRetries = 3 } = createStreamModel({
      byok: params.byok,
      metadata: context,
      onByokFailure: params.onByokFailure,
      onModelAttempt: (modelInfo) => {
        streamSpan?.setAttributes({
          ai_provider: modelInfo.provider,
          ai_model: modelInfo.model,
          ai_model_source: modelInfo.modelSource,
        });
        params.onModelAttempt?.(modelInfo);
      },
    });

    const streamResult = streamText({
      model: params.model || model,
      temperature: 0.3,
      // Reasoning models can spend part of the budget before visible text.
      // A larger cap avoids an empty question in Hindi.
      maxOutputTokens: 800,
      maxRetries,
      abortSignal,
      system: getGenerateFieldQuestionSystemPrompt(
        params.formOverview,
        params.tone,
      ),
      prompt: buildGenerateFieldQuestionPrompt(params),
      onChunk: ({ chunk }) => {
        // Track TTFB on first chunk
        if (!firstTokenReceived && chunk.type === "text-delta") {
          firstTokenReceived = true;
          streamSpan?.addEvent("ttfb");
        }
      },
      onFinish: wrappedOnFinish,
      onError: ({ error }) => {
        console.error(error);
        params.onStreamError?.(error);
      },
      onAbort: () => {
        params.onStreamError?.(abortSignal.reason);
      },
    });

    return streamResult;
  } catch (error) {
    logger.error("streamFieldQuestion failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    streamSpan?.setStatus(
      "error",
      error instanceof Error ? error.message : String(error),
    );
    streamSpan?.end();
    throw error;
  }
}

/**
 * ==================================================================
 * ===================== Helper Functions ===========================
 * ==================================================================
 */

/**
 * System prompt with form context for per-form LLM caching optimization
 * Including formOverview here enables better cache hits within a form's conversations
 * while keeping the prompt static for all fields/turns of that specific form
 *
 * Cache scope: Per-form (same system prompt for all conversations of one form)
 * Cache benefit: ~50-90% cost reduction + faster response times after first request
 */
export function getGenerateFieldQuestionSystemPrompt(
  formOverview: string,
  tone?: FormTone | null,
): string {
  const tonePrompt = buildToneOfVoicePrompt(tone);
  const toneGuideline = tonePrompt
    ? "- Follow the tone of voice section above for all wording"
    : "- Match the tone to the form type (professional, casual, etc.)";

  return `You are a conversational AI that generates natural questions for form fields.

### FORM CONTEXT
${formOverview}

### YOUR TASK
Generate a clear, conversational question for the specified field.
${tonePrompt ? `\n${tonePrompt}\n` : ""}
### GUIDELINES
- Be natural and conversational, not robotic
- For first questions: be welcoming and set the tone
- For follow-ups: acknowledge previous context when relevant
${toneGuideline}
- Keep questions concise and focused

### OUTPUT FORMAT
Respond with only the question text. No explanations or additional formatting.`;
}

/**
 * Builds the user prompt with dynamic field and conversation context
 * formOverview moved to system prompt for better per-form caching
 * This prompt changes with each field extraction and conversation turn
 */
export function buildGenerateFieldQuestionPrompt(
  params: StreamFieldQuestionParams,
): string {
  const conversationContext = buildConversationContextPrompt(params.transcript);
  const collectedFieldsContext = buildCollectedFieldsContextPrompt(
    params.formFieldResponses,
  );
  const responseLanguagePrompt = buildResponseLanguagePrompt(params);

  return `### FIELD TO ASK ABOUT
Name: ${params.currentField.fieldName}
Description: ${params.currentField.fieldDescription}
Field Type: ${params.currentField.fieldConfiguration.inputType}

### QUESTION TYPE
${params.isFirstQuestion ? "First question - welcome the user and start the conversation" : "Follow-up question - build on previous responses"}

${collectedFieldsContext}

${conversationContext}
${responseLanguagePrompt ? `\n${responseLanguagePrompt}\n` : ""}
### INSTRUCTIONS
Generate a ${params.isFirstQuestion ? "welcoming first" : "contextual follow-up"} question for "${params.currentField.fieldName}".`;
}

/**
 * Per-turn language directive. Empty when the respondent is using the form's
 * default language, so English-only prompts stay byte-identical.
 */
export function buildResponseLanguagePrompt(
  params: Pick<StreamFieldQuestionParams, "language" | "defaultLanguage">,
): string {
  if (
    !params.language ||
    !params.defaultLanguage ||
    params.language === params.defaultLanguage
  ) {
    return "";
  }

  const target = getLanguageInfo(params.language);
  const languageName = target?.name ?? params.language;
  const scriptHint = params.language === "hi" ? ", in Devanagari script" : "";

  return `### RESPONSE LANGUAGE
Write the question in ${languageName} (${params.language})${scriptHint}. The respondent may answer in ${languageName}, English or Hinglish; accept all of them. The field name and description above are already in the respondent's language; use them as given.`;
}
