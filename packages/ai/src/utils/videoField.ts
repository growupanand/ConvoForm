import type { CoreConversation } from "@convoform/db/src/schema";

type VideoField = CoreConversation["formFieldResponses"][number];

export type VideoFieldMessages = {
  channelQuestion: (params: {
    fieldName: string;
    fieldDescription: string;
    url: string;
  }) => string;
  reprompt: (error?: string) => string;
};

export const DEFAULT_VIDEO_FIELD_MESSAGES: VideoFieldMessages = {
  channelQuestion: ({ fieldName, fieldDescription, url }) =>
    `${fieldName}\n${fieldDescription}\n\nThis question needs a video, which can't be recorded in chat. Please open the form in your browser to continue: ${url}`,
  reprompt: (error) =>
    error || "That video could not be accepted. Please record the video again.",
};

/**
 * Channel respondents cannot record a video in a chat. The engine uses fixed
 * copy (no model call) and points them at the web form.
 */
export function formatVideoChannelQuestion(
  field: VideoField,
  formId: string,
  messages: VideoFieldMessages = DEFAULT_VIDEO_FIELD_MESSAGES,
): string {
  return messages.channelQuestion({
    fieldName: field.fieldName,
    fieldDescription: field.fieldDescription,
    url: getWebFormLink(formId),
  });
}

export function formatVideoReprompt(options: {
  field: VideoField;
  formId: string;
  isChannel: boolean;
  error?: string;
  messages?: VideoFieldMessages;
}): string {
  const messages = options.messages ?? DEFAULT_VIDEO_FIELD_MESSAGES;

  if (options.isChannel) {
    return formatVideoChannelQuestion(options.field, options.formId, messages);
  }

  // The database validator returns this exact English message for a missing or
  // invalid video. Treat it as the generic case so it can be localized.
  const defaultReprompt = DEFAULT_VIDEO_FIELD_MESSAGES.reprompt();
  const error = options.error === defaultReprompt ? undefined : options.error;

  return messages.reprompt(error);
}

export function getWebFormLink(formId: string) {
  return `${getAppBaseUrl()}/view/${formId}`;
}

function getAppBaseUrl() {
  if (
    process.env.NEXT_PUBLIC_PACKAGE_ENV === "development" ||
    process.env.NODE_ENV === "development"
  ) {
    return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
      /\/$/,
      "",
    );
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    return appUrl.replace(/\/$/, "");
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  return "https://www.convoform.com";
}
