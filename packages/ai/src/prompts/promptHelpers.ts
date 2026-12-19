import type { FormFieldResponses, Transcript } from "@convoform/db/src/schema";
import { getRepeatableGroupResponseEntries } from "@convoform/db/src/schema";

/**
 * Builds conversation context from transcript
 * Pure function with no side effects
 */
export function buildConversationContextPrompt(transcript: Transcript[]) {
  if (transcript.length === 0) {
    return "No conversation history available.";
  }

  const conversationContext = transcript
    .map(
      (message, index) => `${index + 1}. ${message.role}: ${message.content}`,
    )
    .join("\n");

  return `\nConversation summary:\n${conversationContext}\n` as const;
}

/**
 * Builds context from collected fields
 * Pure function with no side effects
 */
export function buildCollectedFieldsContextPrompt(
  formFieldResponses: FormFieldResponses[],
) {
  if (formFieldResponses.length === 0) {
    return "No data was collected during this conversation.";
  }

  const fieldsWithContext = formFieldResponses
    .map(
      (field, index) =>
        `${index + 1}. ${field.fieldName}: ${getPromptFieldValue(field)}`,
    )
    .join("\n");

  return `\nCollected data:\n${fieldsWithContext}\n` as const;
}

/**
 * Group answers are structured JSON. Do not send the raw array to prompts that
 * only need conversation context; expose the entry count instead.
 */
function getPromptFieldValue(field: FormFieldResponses) {
  if (field.fieldConfiguration.inputType === "repeatableGroup") {
    const entries = getRepeatableGroupResponseEntries(
      field.fieldValue,
      field.fieldConfiguration,
    );
    return `[${entries?.length ?? 0} entries]`;
  }

  if (field.fieldConfiguration.inputType === "video") {
    return "[video recorded]";
  }

  if (field.fieldConfiguration.inputType === "photo") {
    return "[photo submitted]";
  }

  return field.fieldValue || "[not provided]";
}
