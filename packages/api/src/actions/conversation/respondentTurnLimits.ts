import { getDailyConversationLimit } from "@convoform/ai/src/byok/config";
import { DEMO_FORM_ID } from "@convoform/common";
import type { CoreConversation } from "@convoform/db/src/schema";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { ConversationAccessError } from "./getTrustedConversationForRespondent";

/** The longest answer a request may carry: a full repeatable group as JSON. */
export const MAX_ANSWER_LENGTH = 20_000;
/** Every other field. The form itself stops typing much earlier. */
export const MAX_TEXT_ANSWER_LENGTH = 5_000;

const BASE_MESSAGES = 100;
const MESSAGES_PER_FIELD = 20;

/**
 * Stops a single conversation from using AI without end. The limits are far
 * above what a real respondent needs, retries included.
 *
 * @throws ConversationAccessError when the answer or conversation is too long.
 */
export function assertRespondentTurnAllowed({
  conversation,
  currentFieldId,
  answerText,
}: {
  conversation: Pick<CoreConversation, "transcript" | "formFieldResponses">;
  currentFieldId: string;
  answerText: string;
}): void {
  const fields = conversation.formFieldResponses;
  const inputType = fields.find((field) => field.id === currentFieldId)
    ?.fieldConfiguration.inputType;
  const maxLength =
    inputType === "repeatableGroup"
      ? MAX_ANSWER_LENGTH
      : MAX_TEXT_ANSWER_LENGTH;

  if (answerText.length > maxLength) {
    throw new ConversationAccessError("This answer is too long", 413);
  }

  const maxMessages = BASE_MESSAGES + fields.length * MESSAGES_PER_FIELD;
  if (conversation.transcript.length >= maxMessages) {
    throw new ConversationAccessError(
      "This conversation reached its message limit",
      429,
    );
  }
}

/**
 * Limits how fast one visitor can start forms.
 *
 * @param visitor - An IP address, or a channel and its sender
 * @param usesSharedAi - The organization has no AI key of its own, so each
 *   start also counts toward its daily allowance
 * @throws RateLimitError
 */
export async function enforceConversationStartLimit({
  visitor,
  formId,
  usesSharedAi,
}: {
  visitor: string;
  formId: string;
  usesSharedAi: boolean;
}): Promise<void> {
  await enforceRateLimit.CONVERSATION_START(visitor);

  // Visitors without a known IP share one bucket, which is too small for this.
  const hasDailyAllowance =
    usesSharedAi &&
    formId !== DEMO_FORM_ID &&
    visitor !== "unknown" &&
    getDailyConversationLimit() !== -1;
  if (hasDailyAllowance) {
    await enforceRateLimit.CONVERSATION_START_PER_FORM(`${formId}:${visitor}`);
  }
}
