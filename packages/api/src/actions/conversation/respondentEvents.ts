import { classifyAIError } from "@convoform/ai";
import { analytics } from "@convoform/analytics";
import { isRateLimitError } from "@convoform/rate-limiter";
import {
  type ConversationEventTracker,
  type TrackedConversation,
  createConversationEventTracker,
} from "./conversationEventTracker";
import { DailyResponseLimitError } from "./conversationStartLimits";

export type ConversationFailureStage =
  | "start"
  | "answer"
  | "switch_language"
  | "save";

export type RespondentEventTracker = ConversationEventTracker & {
  /** Reports an error the respondent saw instead of the next question. */
  trackFailure: (stage: ConversationFailureStage, error: unknown) => void;
};

/** A safe category. Raw messages can contain the answer or database values. */
export function getConversationErrorType(error: unknown): string {
  if (isRateLimitError(error)) return "rate_limited";

  if (error instanceof DailyResponseLimitError) return "daily_limit_reached";

  if (isResponseLimitError(error)) return "response_limit_reached";

  const { errorType } = classifyAIError(error);
  return errorType === "unknown" ? "internal_error" : `ai_${errorType}`;
}

/** The plan limit check throws a plain error with a 403 status as its cause. */
function isResponseLimitError(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "statusCode" in cause &&
    cause.statusCode === 403
  );
}

/** Tracker for the public web form and the channel servers. */
export function createRespondentEventTracker(
  conversation: TrackedConversation,
): RespondentEventTracker {
  const tracker = createConversationEventTracker(conversation, analytics);

  return {
    ...tracker,
    trackFailure: (stage, error) =>
      tracker.track("conversation:failed", {
        stage,
        errorType: getConversationErrorType(error),
      }),
  };
}
