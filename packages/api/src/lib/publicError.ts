import { isRateLimitError } from "@convoform/rate-limiter";
import { TRPCError } from "@trpc/server";

export const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

/**
 * An error whose message is written for the person who sees it. Throw this, or
 * a `TRPCError` with a message of its own, when the caller should know what
 * happened. The message of any other error stays on the server.
 */
export class PublicError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "PublicError";
  }
}

/**
 * The message a caller may see. Messages from the database, a provider or a
 * library can hold queries, answers or addresses, so they become generic.
 */
export function getPublicErrorMessage(error: unknown): string {
  if (error instanceof PublicError || isRateLimitError(error)) {
    return error.message;
  }

  if (error instanceof TRPCError) {
    // tRPC wraps unknown errors and copies their message.
    const isWrapped =
      error.cause !== undefined && error.message === error.cause.message;
    if (isWrapped && error.code === "INTERNAL_SERVER_ERROR") {
      return getPublicErrorMessage(error.cause);
    }
    return error.message;
  }

  return GENERIC_ERROR_MESSAGE;
}

/** Details for the server log, without the values of a failed query. */
export function describeErrorForLog(error: unknown): {
  name: string;
  message: string;
  cause?: string;
} {
  if (!(error instanceof Error)) {
    return { name: typeof error, message: "Unknown error" };
  }

  const source =
    error instanceof TRPCError && error.cause ? error.cause : error;
  return {
    name: source.name,
    message: removeQueryParams(source.message),
    ...(source.cause instanceof Error
      ? { cause: removeQueryParams(source.cause.message) }
      : {}),
  };
}

/** Drizzle adds the values of a query after the query text. */
function removeQueryParams(message: string) {
  return message.split(/\n\s*params:/)[0] ?? "";
}
