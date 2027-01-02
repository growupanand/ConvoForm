import { RateLimitError } from "./errors";
import { limitInMemory } from "./memory";
import { ratelimit, redis } from "./redis";
import { RateLimitCategory } from "./types";
import { timeAhead } from "./utils";

// ============================================================================
// RATE LIMITING ENFORCEMENT
// ============================================================================

/**
 * Internal helper function to enforce rate limiting
 */
const enforceRateLimitInternal = async (
  identifier: string | undefined,
  category: RateLimitCategory,
  customErrorMessage?: string,
): Promise<void> => {
  // Use default identifier if none provided
  const finalIdentifier = identifier ?? "anonymous";

  // Check rate limit and throw error if exceeded
  const result = await checkLimit(category, finalIdentifier);
  if (!result) {
    return;
  }
  const { success, reset: resetTimeStamp } = result;

  if (!success) {
    const defaultMessage = `Rate limit exceeded. Try again in ${timeAhead(resetTimeStamp)}.`;
    const errorMessage = customErrorMessage ?? defaultMessage;

    throw new RateLimitError(errorMessage, resetTimeStamp);
  }
};

/**
 * Uses Redis when it is configured. Production without Redis counts in memory,
 * so a self-hosted server is never without limits. Development has none.
 */
async function checkLimit(
  category: RateLimitCategory,
  identifier: string,
): Promise<{ success: boolean; reset: number } | null> {
  if (redis && ratelimit) {
    return ratelimit[category].limit(identifier);
  }

  return process.env.NODE_ENV === "production"
    ? limitInMemory(category, identifier)
    : null;
}

/**
 * Method-based rate limiting API
 * Each category has its own method for cleaner usage
 *
 * @example
 * ```typescript
 * // General rate limiting with identifier
 * await enforceRateLimit.COMMON("user_123");
 *
 * // Anonymous rate limiting (uses "anonymous" as identifier)
 * await enforceRateLimit.AI_PUBLIC_SESSION();
 *
 * // With identifier and custom error message
 * await enforceRateLimit.AI_PROTECTED_SESSION(
 *   "user_123",
 *   "Too many AI requests. Please wait."
 * );
 *
 * // Anonymous with custom error message
 * await enforceRateLimit.AI_PUBLIC_SESSION(
 *   undefined,
 *   "Custom error for anonymous users"
 * );
 * ```
 */
export const enforceRateLimit = {
  /**
   * General purpose rate limiting (200 requests per 60 seconds)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  COMMON: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.COMMON,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for resource creation operations (2 requests per 10 seconds)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  CORE_CREATE: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.CORE_CREATE,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for resource editing operations (4 requests per 10 seconds)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  CORE_EDIT: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.CORE_EDIT,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for AI requests from public sessions (400 requests per day)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  AI_PUBLIC_SESSION: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.AI_PUBLIC_SESSION,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for the public AI form generator (10 requests per day). It
   * runs on ConvoForm's shared AI key, so one visitor must not use much of it.
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  AI_PUBLIC_FORM_GENERATION: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.AI_PUBLIC_FORM_GENERATION,
      customErrorMessage,
    );
  },

  /**
   * Conversations started from one IP address (60 per 10 minutes)
   * @param identifier - The IP address, or the sender on a channel
   * @param customErrorMessage - Optional custom error message
   */
  CONVERSATION_START: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.CONVERSATION_START,
      customErrorMessage,
    );
  },

  /**
   * Conversations one visitor starts on one form (10 per day)
   * @param identifier - The visitor and the form
   * @param customErrorMessage - Optional custom error message
   */
  CONVERSATION_START_PER_FORM: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.CONVERSATION_START_PER_FORM,
      customErrorMessage,
    );
  },

  /**
   * Answers in one conversation (30 per minute)
   * @param identifier - The conversation, or the sender on a channel
   * @param customErrorMessage - Optional custom error message
   */
  CONVERSATION_ANSWER: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.CONVERSATION_ANSWER,
      customErrorMessage,
    );
  },

  /**
   * Answers from one IP address (300 per minute)
   * @param identifier - The IP address
   * @param customErrorMessage - Optional custom error message
   */
  CONVERSATION_ANSWER_PER_IP: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.CONVERSATION_ANSWER_PER_IP,
      customErrorMessage,
    );
  },

  /**
   * Insights generated for one conversation (5 per hour)
   * @param identifier - The conversation
   * @param customErrorMessage - Optional custom error message
   */
  CONVERSATION_INSIGHTS: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.CONVERSATION_INSIGHTS,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for AI requests from authenticated sessions (150 requests per day)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  AI_PROTECTED_SESSION: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.AI_PROTECTED_SESSION,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for BYOK provider connection tests (20 requests per hour)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  AI_CREDENTIAL_TEST: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.AI_CREDENTIAL_TEST,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for stateless AI previews in the form editor
   * (150 requests per hour, per user)
   * @param identifier - Unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  AI_EDITOR_PREVIEW: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.AI_EDITOR_PREVIEW,
      customErrorMessage,
    );
  },

  /**
   * Performance traces sent by browsers (120 per minute)
   * @param identifier - The IP address
   * @param customErrorMessage - Optional custom error message
   */
  TRACE_INGEST: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.TRACE_INGEST,
      customErrorMessage,
    );
  },

  /**
   * Rate limiting for file upload operations (1 request per 10 seconds)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  FILE_UPLOAD: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.FILE_UPLOAD,
      customErrorMessage,
    );
  },

  /**
   * Video upload operations (5 requests per minute, per conversation)
   * @param identifier - Optional unique identifier for the conversation
   * @param customErrorMessage - Optional custom error message
   */
  VIDEO_UPLOAD: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.VIDEO_UPLOAD,
      customErrorMessage,
    );
  },

  /**
   * Photo upload operations (5 requests per minute, per conversation)
   * @param identifier - Optional unique identifier for the conversation
   * @param customErrorMessage - Optional custom error message
   */
  PHOTO_UPLOAD: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.PHOTO_UPLOAD,
      customErrorMessage,
    );
  },

  /**
   * Continue-on-desktop emails (3 requests per day, per user)
   * @param identifier - Optional unique identifier for the user/client (defaults to "anonymous")
   * @param customErrorMessage - Optional custom error message
   */
  DESKTOP_HANDOFF: async (
    identifier?: string,
    customErrorMessage?: string,
  ): Promise<void> => {
    return enforceRateLimitInternal(
      identifier,
      RateLimitCategory.DESKTOP_HANDOFF,
      customErrorMessage,
    );
  },
} as const;
