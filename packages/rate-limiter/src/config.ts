import { RateLimitCategory, RateLimitPrefix } from "./types";

// ============================================================================
// RATE LIMIT CONFIGURATIONS
// ============================================================================

/**
 * Rate limit configurations for different operation types
 * Each configuration specifies the number of requests allowed within a time window
 */
export const RATE_LIMIT_CONFIGS = {
  [RateLimitCategory.COMMON]: {
    requests: 200,
    window: "60s",
    prefix: RateLimitPrefix.API,
    description: "General API requests",
  },
  [RateLimitCategory.CORE_CREATE]: {
    requests: 2,
    window: "10s",
    prefix: RateLimitPrefix.API,
    description: "Resource creation operations",
  },
  [RateLimitCategory.CORE_EDIT]: {
    requests: 4,
    window: "10s",
    prefix: RateLimitPrefix.API,
    description: "Resource editing operations",
  },
  [RateLimitCategory.AI_PUBLIC_SESSION]: {
    requests: 400,
    window: "1d",
    prefix: RateLimitPrefix.AI,
    description: "AI requests from unidentified users",
  },
  [RateLimitCategory.AI_PUBLIC_FORM_GENERATION]: {
    requests: 10,
    window: "1d",
    prefix: RateLimitPrefix.AI,
    description: "AI form generation by unidentified users",
  },
  // High enough for an office or event that shares one IP address.
  [RateLimitCategory.CONVERSATION_START]: {
    requests: 60,
    window: "10m",
    prefix: RateLimitPrefix.AI,
    description: "Conversations started from one IP address",
  },
  // Half of an organization's daily allowance on the shared AI key, so one
  // visitor can't use it up alone.
  [RateLimitCategory.CONVERSATION_START_PER_FORM]: {
    requests: 10,
    window: "1d",
    prefix: RateLimitPrefix.AI,
    description: "Conversations started by one visitor on one form",
  },
  [RateLimitCategory.CONVERSATION_ANSWER]: {
    requests: 30,
    window: "60s",
    prefix: RateLimitPrefix.AI,
    description: "Answers in one conversation",
  },
  [RateLimitCategory.CONVERSATION_ANSWER_PER_IP]: {
    requests: 300,
    window: "60s",
    prefix: RateLimitPrefix.AI,
    description: "Answers from one IP address",
  },
  [RateLimitCategory.CONVERSATION_INSIGHTS]: {
    requests: 5,
    window: "1h",
    prefix: RateLimitPrefix.AI,
    description: "Insights generated for one conversation",
  },
  [RateLimitCategory.AI_PROTECTED_SESSION]: {
    requests: 150,
    window: "1d",
    prefix: RateLimitPrefix.AI,
    description: "AI requests from authenticated users",
  },
  [RateLimitCategory.AI_CREDENTIAL_TEST]: {
    requests: 20,
    window: "1h",
    prefix: RateLimitPrefix.AI,
    description: "BYOK provider connection tests",
  },
  [RateLimitCategory.AI_EDITOR_PREVIEW]: {
    requests: 150,
    window: "1h",
    prefix: RateLimitPrefix.AI,
    description: "AI preview requests in the form editor",
  },
  [RateLimitCategory.TRACE_INGEST]: {
    requests: 120,
    window: "60s",
    prefix: RateLimitPrefix.API,
    description: "Performance traces sent by browsers",
  },
  [RateLimitCategory.FILE_UPLOAD]: {
    requests: 1,
    window: "10s",
    prefix: RateLimitPrefix.FILE,
    description: "File upload operations",
  },
  [RateLimitCategory.VIDEO_UPLOAD]: {
    requests: 5,
    window: "60s",
    prefix: RateLimitPrefix.FILE,
    description: "Video upload operations",
  },
  [RateLimitCategory.PHOTO_UPLOAD]: {
    requests: 5,
    window: "60s",
    prefix: RateLimitPrefix.FILE,
    description: "Photo upload operations",
  },
  [RateLimitCategory.DESKTOP_HANDOFF]: {
    requests: 3,
    window: "1d",
    prefix: RateLimitPrefix.API,
    description: "Continue-on-desktop emails to the signed-in user",
  },
} as const;
