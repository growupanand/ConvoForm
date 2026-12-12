import type { CoreConversation } from "@convoform/db/src/schema";

type VideoField = CoreConversation["formFieldResponses"][number];

/**
 * Channel respondents cannot record a video in a chat. The engine uses fixed
 * copy (no model call) and points them at the web form.
 */
export function formatVideoChannelQuestion(
  field: VideoField,
  formId: string,
): string {
  return `${field.fieldName}\n${field.fieldDescription}\n\nThis question needs a video, which can't be recorded in chat. Please open the form in your browser to continue: ${getWebFormLink(formId)}`;
}

export function formatVideoReprompt(options: {
  field: VideoField;
  formId: string;
  isChannel: boolean;
  error?: string;
}): string {
  if (options.isChannel) {
    return formatVideoChannelQuestion(options.field, options.formId);
  }

  return (
    options.error ||
    "That video could not be accepted. Please record the video again."
  );
}

function getWebFormLink(formId: string) {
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
