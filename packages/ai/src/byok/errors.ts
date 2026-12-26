import {
  APICallError,
  type LanguageModel,
  RetryError,
  wrapLanguageModel,
} from "ai";
import {
  type AIErrorType,
  SafeAIError,
  classifyAIError,
} from "../utils/classifyAIError";

type LanguageModelInstance = Exclude<LanguageModel, string>;

/**
 * The organization's key did not work and ConvoForm's key may not be used,
 * because the daily fallback cap is used up.
 */
export class ByokFallbackUnavailableError extends SafeAIError {
  constructor(errorType: AIErrorType, httpStatus?: number) {
    super(
      "The organization's AI key failed and the fallback limit is used up",
      errorType,
      httpStatus,
    );
    this.name = "ByokFallbackUnavailableError";
  }
}

export class ByokTimeoutError extends SafeAIError {
  constructor() {
    super("The organization's AI provider did not respond in time", "timeout");
    this.name = "ByokTimeoutError";
  }
}

/**
 * Drops everything a provider wrote. Its messages, bodies and headers can echo
 * part of the key, and PostHog tracing stores the whole error object.
 */
export function toSafeProviderError(error: unknown): Error {
  if (error instanceof SafeAIError) {
    return error;
  }

  const { errorType, httpStatus } = classifyAIError(error);
  const source = RetryError.isInstance(error) ? error.lastError : error;

  // Kept as an API error so the AI SDK still knows if it may retry.
  if (APICallError.isInstance(source)) {
    return new APICallError({
      message: `AI provider request failed (${errorType})`,
      url: "",
      requestBodyValues: {},
      statusCode: httpStatus,
      isRetryable: source.isRetryable,
    });
  }

  return new SafeAIError(
    `AI provider request failed (${errorType})`,
    errorType,
    httpStatus,
  );
}

/** Makes sure no raw provider error leaves the model, not even to tracing. */
export function withSafeErrors(
  model: LanguageModelInstance,
): LanguageModelInstance {
  return wrapLanguageModel({
    model,
    middleware: {
      wrapGenerate: async ({ doGenerate }) => {
        try {
          return await doGenerate();
        } catch (error) {
          throw toSafeProviderError(error);
        }
      },
      wrapStream: async ({ doStream }) => {
        try {
          const { stream, ...rest } = await doStream();
          return {
            ...rest,
            stream: stream.pipeThrough(
              new TransformStream({
                transform(part, controller) {
                  controller.enqueue(
                    part.type === "error"
                      ? { ...part, error: toSafeProviderError(part.error) }
                      : part,
                  );
                },
              }),
            ),
          };
        } catch (error) {
          throw toSafeProviderError(error);
        }
      },
    },
  });
}
