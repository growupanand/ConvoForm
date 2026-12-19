import type { PhotoAnswerValidationInput } from "@convoform/ai";
import { eq } from "@convoform/db";
import { PHOTO_STORED_PATH_PREFIX, fileUpload } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/**
 * Validate a photo answer submitted by a respondent.
 *
 * The answer value is a `FileUpload.id`. Accept it only when the row is a
 * non-deleted photo that belongs to this conversation and organization. Photo
 * rows are identified by their `photos/` storage prefix because their MIME
 * type overlaps with document uploads.
 */
export async function validatePhotoAnswer(
  input: PhotoAnswerValidationInput,
  ctx: Pick<ActionContext, "db">,
): Promise<{ valid: boolean; error?: string }> {
  const fileRecord = await ctx.db.query.fileUpload.findFirst({
    where: (file, { and, eq, like }) =>
      and(
        eq(file.id, input.fileId),
        eq(file.conversationId, input.conversationId),
        eq(file.organizationId, input.organizationId),
        eq(file.isDeleted, false),
        like(file.storedPath, `${PHOTO_STORED_PATH_PREFIX}%`),
      ),
    columns: { id: true },
  });

  if (!fileRecord) {
    return {
      valid: false,
      error: "That photo could not be accepted. Please choose the photo again.",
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
