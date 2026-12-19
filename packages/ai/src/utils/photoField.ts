import type { CoreConversation } from "@convoform/db/src/schema";
import { getWebFormLink } from "./videoField";

type PhotoField = CoreConversation["formFieldResponses"][number];

export type PhotoFieldMessages = {
  channelQuestion: (params: {
    fieldName: string;
    fieldDescription: string;
    url: string;
  }) => string;
  reprompt: (error?: string) => string;
};

export const DEFAULT_PHOTO_FIELD_MESSAGES: PhotoFieldMessages = {
  channelQuestion: ({ fieldName, fieldDescription, url }) =>
    `${fieldName}\n${fieldDescription}\n\nThis question needs a photo, which can't be added in chat. Please open the form in your browser to continue: ${url}`,
  reprompt: (error) =>
    error || "That photo could not be accepted. Please choose the photo again.",
};

/**
 * Channel respondents cannot take or upload a photo in a chat. The engine uses
 * fixed copy (no model call) and points them at the web form.
 */
export function formatPhotoChannelQuestion(
  field: PhotoField,
  formId: string,
  messages: PhotoFieldMessages = DEFAULT_PHOTO_FIELD_MESSAGES,
): string {
  return messages.channelQuestion({
    fieldName: field.fieldName,
    fieldDescription: field.fieldDescription,
    url: getWebFormLink(formId),
  });
}

export function formatPhotoReprompt(options: {
  field: PhotoField;
  formId: string;
  isChannel: boolean;
  error?: string;
  messages?: PhotoFieldMessages;
}): string {
  const messages = options.messages ?? DEFAULT_PHOTO_FIELD_MESSAGES;

  if (options.isChannel) {
    return formatPhotoChannelQuestion(options.field, options.formId, messages);
  }

  // The database validator returns this exact English message for a missing or
  // invalid photo. Treat it as the generic case so it can be localized.
  const defaultReprompt = DEFAULT_PHOTO_FIELD_MESSAGES.reprompt();
  const error = options.error === defaultReprompt ? undefined : options.error;

  return messages.reprompt(error);
}
