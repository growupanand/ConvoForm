import type { VideoAnswerValidationInput } from "@convoform/ai";
import { eq } from "@convoform/db";
import { fileUpload } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/**
 * Validate a video answer submitted by a respondent.
 *
 * The answer value is a `FileUpload.id`. Accept it only when the row is a
 * non-deleted video that belongs to this conversation and organization. This
 * is the check the existing fileUpload field is missing.
 */
export async function validateVideoAnswer(
  input: VideoAnswerValidationInput,
  ctx: Pick<ActionContext, "db">,
): Promise<{ valid: boolean; error?: string }> {
  const fileRecord = await ctx.db.query.fileUpload.findFirst({
    where: (file, { and, eq, like }) =>
      and(
        eq(file.id, input.fileId),
        eq(file.conversationId, input.conversationId),
        eq(file.organizationId, input.organizationId),
        eq(file.isDeleted, false),
        like(file.mimeType, "video/%"),
      ),
    columns: { id: true },
  });

  if (!fileRecord) {
    return {
      valid: false,
      error: "That video could not be accepted. Please record the video again.",
    };
  }

  // The upload gets a short retention window at completeUpload. Once the
  // answer is actually saved, it becomes a permanent answer and must not be
  // swept by the expired-file cleanup job.
  await ctx.db
    .update(fileUpload)
    .set({ expiresAt: null })
    .where(eq(fileUpload.id, input.fileId));

  return { valid: true };
}
