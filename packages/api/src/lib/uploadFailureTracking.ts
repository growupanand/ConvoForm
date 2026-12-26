import type { analytics } from "@convoform/analytics";
import { isRateLimitError } from "@convoform/rate-limiter";
import type { TRPCError } from "@trpc/server";
import { createConversationEventTracker } from "../actions/conversation/conversationEventTracker";
import { t } from "../trpc";

type UploadInput = {
  conversationId: string;
  fieldId?: string;
  mimeType?: string;
  fileType?: string;
  sizeBytes?: number;
  fileSize?: number;
};

/** A safe category. Error messages can contain storage or database details. */
export function getUploadErrorType(error: TRPCError): string {
  const cause: unknown = error.cause;
  if (isRateLimitError(error) || isRateLimitError(cause)) return "rate_limited";

  const detail = cause instanceof Error ? cause.cause : undefined;
  if (
    typeof detail === "object" &&
    detail !== null &&
    "errorType" in detail &&
    typeof detail.errorType === "string"
  ) {
    return detail.errorType;
  }

  return error.code.toLowerCase();
}

/**
 * Reports a failed respondent upload as `fileUpload:failed`. Add it after
 * `.input()`; the error still reaches the respondent unchanged.
 */
export function trackUploadFailure(
  analyticsClient: Pick<typeof analytics, "track">,
  uploadType: "file" | "photo" | "video",
  stage: "upload" | "create_upload" | "complete_upload",
) {
  return t.middleware(async ({ ctx, input, next }) => {
    const result = await next();

    // Without a valid conversation token the id in the input is not trusted.
    if (result.ok || result.error.code === "UNAUTHORIZED") {
      return result;
    }

    const upload = input as UploadInput;

    try {
      const conversation = await ctx.db.query.conversation.findFirst({
        where: (conversation, { eq }) =>
          eq(conversation.id, upload.conversationId),
      });

      if (conversation) {
        const fieldId = upload.fieldId ?? conversation.currentFieldId;
        const fields = conversation.formFieldResponses;
        const fieldIndex = fields.findIndex((field) => field.id === fieldId);
        const tracker = createConversationEventTracker(
          conversation,
          analyticsClient,
        );

        tracker.track("fileUpload:failed", {
          uploadType,
          stage,
          errorType: getUploadErrorType(result.error),
          fieldId,
          fieldType: fields[fieldIndex]?.fieldConfiguration.inputType,
          fieldIndex,
          totalFields: fields.length,
          mimeType: upload.mimeType ?? upload.fileType,
          fileSize: upload.sizeBytes ?? upload.fileSize,
        });
        await tracker.settle();
      }
    } catch (error) {
      console.warn("Failed to track upload failure:", error);
    }

    return result;
  });
}
