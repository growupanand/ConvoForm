import {
  APICallError,
  JSONParseError,
  NoContentGeneratedError,
  NoObjectGeneratedError,
  RetryError,
  TypeValidationError,
} from "ai";
import { DecisionCheckError, DecisionProviderError } from "../decision/errors";

export type AIErrorType =
  | "timeout"
  | "rate_limited"
  | "auth_error"
  | "invalid_request"
  | "provider_error"
  | "invalid_response"
  | "empty_response"
  | "network_error"
  | "unknown";

/** An error that already holds only a safe category, never provider text. */
export class SafeAIError extends Error {
  constructor(
    message: string,
    readonly errorType: AIErrorType,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "SafeAIError";
  }
}

/**
 * Reduces an AI SDK error to a safe category for analytics. The message is
 * never returned: provider errors can contain the prompt and the answer.
 */
export function classifyAIError(error: unknown): {
  errorType: AIErrorType;
  httpStatus?: number;
} {
  if (RetryError.isInstance(error)) {
    return classifyAIError(error.lastError);
  }

  if (error instanceof SafeAIError) {
    return {
      errorType: error.errorType,
      ...(error.httpStatus !== undefined
        ? { httpStatus: error.httpStatus }
        : {}),
    };
  }

  if (error instanceof DecisionProviderError && error.httpStatus) {
    const { httpStatus } = error;
    return { errorType: getHttpErrorType(httpStatus), httpStatus };
  }

  if (error instanceof DecisionCheckError) {
    return {
      errorType:
        error.reason === "missing_credentials" ? "auth_error" : error.reason,
    };
  }

  if (APICallError.isInstance(error)) {
    const httpStatus = error.statusCode;
    return httpStatus === undefined
      ? { errorType: "network_error" }
      : { errorType: getHttpErrorType(httpStatus), httpStatus };
  }

  if (NoContentGeneratedError.isInstance(error)) {
    return { errorType: "empty_response" };
  }

  if (
    NoObjectGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  ) {
    return { errorType: "invalid_response" };
  }

  // DOMException is not always an Error, so check the name on any object.
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? error.name
      : undefined;

  if (name === "TimeoutError" || name === "AbortError") {
    return { errorType: "timeout" };
  }

  if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
    return { errorType: "network_error" };
  }

  return { errorType: "unknown" };
}

function getHttpErrorType(httpStatus: number): AIErrorType {
  if (httpStatus === 429) return "rate_limited";
  if (httpStatus === 401 || httpStatus === 403) return "auth_error";
  if (httpStatus === 408 || httpStatus === 504) return "timeout";
  if (httpStatus >= 500) return "provider_error";
  return "invalid_request";
}
