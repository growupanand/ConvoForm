import type { analytics } from "@convoform/analytics";
import { and, eq, like, sql, sum } from "@convoform/db";
import {
  PHOTO_LIMITS,
  PHOTO_STORED_PATH_PREFIX,
  PHOTO_VIEW_URL_EXPIRES_IN_SECONDS,
  type PhotoInputConfigSchema,
  fileUpload,
  getPhotoFileExtension,
  isAllowedPhotoUploadMimeType,
  normalizePhotoMimeType,
} from "@convoform/db/src/schema";
import type {
  fileStorageService,
  isValidPhotoMagicBytes,
} from "@convoform/file-storage";
import type { enforceRateLimit } from "@convoform/rate-limiter";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";

import type { assertConversationToken } from "../lib/conversationToken";
import { trackUploadFailure } from "../lib/uploadFailureTracking";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { publicProcedure } from "../procedures/publicProcedure";
import { type TRPCContext, createTRPCRouter } from "../trpc";

const PHOTO_QUOTA_LIKE_PATTERN = `${PHOTO_STORED_PATH_PREFIX}%`;

const createUploadInputSchema = z.object({
  conversationId: z.string().min(1),
  fieldId: z.string().min(1),
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().min(1),
});

const completeUploadInputSchema = z.object({
  conversationId: z.string().min(1),
  fieldId: z.string().min(1),
  key: z.string().min(1).max(500),
});

const fileIdInputSchema = z.object({ fileId: z.string().min(1) });

export type PhotoRouterDeps = {
  fileStorageService: Pick<
    typeof fileStorageService,
    | "createPhotoUploadUrl"
    | "getPhotoPendingPrefix"
    | "getFinalPhotoKey"
    | "headObject"
    | "readObjectPrefix"
    | "copyObject"
    | "deleteFile"
    | "getPlaybackUrl"
  >;
  analytics: Pick<typeof analytics, "track">;
  enforceRateLimit: Pick<typeof enforceRateLimit, "PHOTO_UPLOAD">;
  assertConversationToken: typeof assertConversationToken;
  isValidPhotoMagicBytes: typeof isValidPhotoMagicBytes;
};

async function getPhotoStorageUsed(
  db: TRPCContext["db"],
  organizationId: string,
) {
  const [result] = await db
    .select({ total: sum(fileUpload.fileSize) })
    .from(fileUpload)
    .where(
      and(
        eq(fileUpload.organizationId, organizationId),
        eq(fileUpload.isDeleted, false),
        like(fileUpload.storedPath, PHOTO_QUOTA_LIKE_PATTERN),
      ),
    );

  return Number(result?.total ?? 0);
}

function getPhotoField(
  conversation:
    | {
        formFieldResponses: Array<{
          id: string;
          fieldName: string;
          fieldConfiguration: {
            inputType: string;
            inputConfiguration: unknown;
          };
        }>;
      }
    | null
    | undefined,
  fieldId: string,
) {
  const field = conversation?.formFieldResponses.find(
    (candidate) => candidate.id === fieldId,
  );

  if (!field || field.fieldConfiguration.inputType !== "photo") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This question does not accept a photo",
    });
  }

  return {
    ...field,
    inputConfiguration: field.fieldConfiguration
      .inputConfiguration as PhotoInputConfigSchema,
  };
}

function sanitizeName(value: string) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "answer"
  );
}

async function deletePendingObjectQuietly(
  storage: PhotoRouterDeps["fileStorageService"],
  key: string,
) {
  try {
    await storage.deleteFile(key);
  } catch (error) {
    console.error("Failed to delete rejected pending photo upload:", error);
  }
}

async function assertFormAcceptingResponses(
  ctx: TRPCContext,
  conversation: {
    formId: string;
    metaData?: { isOwnerPreview?: boolean } | null;
  },
) {
  if (conversation.metaData?.isOwnerPreview) {
    return;
  }

  const formRecord = await ctx.db.query.form.findFirst({
    where: (form, { eq }) => eq(form.id, conversation.formId),
    columns: { isPublished: true },
  });

  if (!formRecord?.isPublished) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This form is no longer accepting responses",
    });
  }
}

export function createPhotoRouter(deps: PhotoRouterDeps) {
  const deletePendingObject = (key: string) =>
    deletePendingObjectQuietly(deps.fileStorageService, key);

  return createTRPCRouter({
    /**
     * Step 1: validate the request and return a presigned PUT. Nothing is
     * written to our database here; the browser uploads straight to R2.
     */
    createUpload: publicProcedure
      .input(createUploadInputSchema)
      .use(trackUploadFailure(deps.analytics, "photo", "create_upload"))
      .mutation(async ({ input, ctx }) => {
        await deps.assertConversationToken(ctx.headers, input.conversationId);

        const conversation = await ctx.db.query.conversation.findFirst({
          where: (conversation, { eq }) =>
            eq(conversation.id, input.conversationId),
        });

        if (!conversation) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Conversation not found",
          });
        }

        if (conversation.finishedAt) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This form has already been submitted",
          });
        }

        await assertFormAcceptingResponses(ctx, conversation);

        const field = getPhotoField(conversation, input.fieldId);
        const mimeType = normalizePhotoMimeType(input.mimeType);

        if (!isAllowedPhotoUploadMimeType(mimeType)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Unsupported photo format. Please choose a JPEG, PNG or WebP image.",
          });
        }

        if (
          input.sizeBytes > PHOTO_LIMITS.MAX_UPLOAD_SIZE ||
          input.sizeBytes < 1 ||
          !Number.isInteger(input.sizeBytes)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This photo is too large. Choose a smaller photo.",
          });
        }

        await deps.enforceRateLimit.PHOTO_UPLOAD(
          input.conversationId,
          "Too many upload attempts. Please wait a moment and try again.",
        );

        const usedBytes = await getPhotoStorageUsed(
          ctx.db,
          conversation.organizationId,
        );

        if (usedBytes + input.sizeBytes > PHOTO_LIMITS.MAX_STORAGE_PER_ORG) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "This form can't accept photos right now. Please contact the form owner.",
          });
        }

        const upload = await deps.fileStorageService.createPhotoUploadUrl({
          organizationId: conversation.organizationId,
          formId: conversation.formId,
          conversationId: conversation.id,
          mimeType,
          sizeBytes: input.sizeBytes,
        });

        await deps.analytics.track("photo:create", {
          distinctId: ctx.auth.userId ?? undefined,
          properties: {
            organizationId: conversation.organizationId,
            formId: conversation.formId,
            conversationId: conversation.id,
            fieldId: field.id,
            mimeType,
            fileSize: input.sizeBytes,
          },
        });

        return upload;
      }),

    /**
     * Step 3: verify the uploaded object, copy it out of `photo-pending/`, and
     * insert the FileUpload row. The pending object never counts as an answer.
     */
    completeUpload: publicProcedure
      .input(completeUploadInputSchema)
      .use(trackUploadFailure(deps.analytics, "photo", "complete_upload"))
      .mutation(async ({ input, ctx }) => {
        await deps.assertConversationToken(ctx.headers, input.conversationId);

        const conversation = await ctx.db.query.conversation.findFirst({
          where: (conversation, { eq }) =>
            eq(conversation.id, input.conversationId),
        });

        if (!conversation) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Conversation not found",
          });
        }

        if (conversation.finishedAt) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This form has already been submitted",
          });
        }

        const field = getPhotoField(conversation, input.fieldId);
        await assertFormAcceptingResponses(ctx, conversation);

        const expectedPrefix = deps.fileStorageService.getPhotoPendingPrefix({
          organizationId: conversation.organizationId,
          formId: conversation.formId,
          conversationId: conversation.id,
        });

        if (!input.key.startsWith(`${expectedPrefix}/`)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Invalid photo upload",
          });
        }

        const pendingFileName = input.key.slice(expectedPrefix.length + 1);
        if (!/^[a-zA-Z0-9_-]{8,128}\.(jpg|heic|heif)$/.test(pendingFileName)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Invalid photo upload",
          });
        }

        const finalKey = deps.fileStorageService.getFinalPhotoKey(input.key);

        const existingFile = await ctx.db.query.fileUpload.findFirst({
          where: (file, { and, eq }) =>
            and(eq(file.storedPath, finalKey), eq(file.isDeleted, false)),
          columns: { id: true },
        });

        if (existingFile) {
          return { fileId: existingFile.id };
        }

        const head = await deps.fileStorageService.headObject(input.key);
        if (!head) {
          await deletePendingObject(input.key);
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "The photo upload did not finish. Please try again.",
          });
        }

        const mimeType = normalizePhotoMimeType(head.contentType);
        const extension = getPhotoFileExtension(mimeType);

        if (
          !isAllowedPhotoUploadMimeType(mimeType) ||
          extension !== pendingFileName.split(".").pop() ||
          head.contentLength < 1 ||
          head.contentLength > PHOTO_LIMITS.MAX_UPLOAD_SIZE
        ) {
          await deletePendingObject(input.key);
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That photo could not be accepted. Please try again.",
          });
        }

        try {
          const magicBytes = await deps.fileStorageService.readObjectPrefix(
            input.key,
            32,
          );

          if (!deps.isValidPhotoMagicBytes(magicBytes, mimeType)) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "That photo could not be accepted. Please try again.",
            });
          }
        } catch (error) {
          await deletePendingObject(input.key);
          if (error instanceof TRPCError) {
            throw error;
          }
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That photo could not be accepted. Please try again.",
          });
        }

        let copied = false;

        try {
          await deps.fileStorageService.copyObject(input.key, finalKey);
          copied = true;
          await deletePendingObject(input.key);

          const originalName = `photo-${sanitizeName(field.fieldName)}.${extension}`;
          const expiresAt = new Date(
            Date.now() + PHOTO_LIMITS.UNANSWERED_PHOTO_RETENTION_MS,
          );
          const quotaLockKey = `photo-quota:${conversation.organizationId}`;

          // Re-check the quota under a per-organization advisory lock so two
          // simultaneous uploads cannot both pass the pre-copy check.
          const savedFile = await ctx.db.transaction(async (tx) => {
            await tx.execute(
              sql`select pg_advisory_xact_lock(hashtextextended(${quotaLockKey}, 0))`,
            );

            const [usage] = await tx
              .select({ total: sum(fileUpload.fileSize) })
              .from(fileUpload)
              .where(
                and(
                  eq(fileUpload.organizationId, conversation.organizationId),
                  eq(fileUpload.isDeleted, false),
                  like(fileUpload.storedPath, PHOTO_QUOTA_LIKE_PATTERN),
                ),
              );

            const usedBytes = Number(usage?.total ?? 0);

            if (
              usedBytes + head.contentLength >
              PHOTO_LIMITS.MAX_STORAGE_PER_ORG
            ) {
              throw new TRPCError({
                code: "PRECONDITION_FAILED",
                message:
                  "This form can't accept photos right now. Please contact the form owner.",
              });
            }

            const [row] = await tx
              .insert(fileUpload)
              .values({
                originalName,
                storedName: finalKey.split("/").pop() ?? originalName,
                storedPath: finalKey,
                thumbnailPath: null,
                mimeType,
                fileSize: head.contentLength,
                organizationId: conversation.organizationId,
                formId: conversation.formId,
                conversationId: conversation.id,
                expiresAt,
                isDeleted: false,
                downloadCount: 0,
              })
              .returning();

            if (!row) {
              throw new Error("Failed to save photo metadata");
            }

            return row;
          });

          try {
            await deps.analytics.track("photo:complete", {
              distinctId: ctx.auth.userId ?? undefined,
              properties: {
                fileId: savedFile.id,
                organizationId: conversation.organizationId,
                formId: conversation.formId,
                conversationId: conversation.id,
                fieldId: field.id,
                mimeType,
                fileSize: savedFile.fileSize,
              },
            });
          } catch (analyticsError) {
            // The upload is already committed; analytics must never trigger
            // cleanup of the saved R2 object or fail the answer.
            console.error("Failed to track photo completion:", analyticsError);
          }

          return { fileId: savedFile.id };
        } catch (error) {
          if (copied) {
            await deletePendingObject(finalKey);
          }
          console.error("Photo completion error:", error);

          if (error instanceof TRPCError) {
            throw error;
          }

          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Could not save the photo. Please try again.",
          });
        }
      }),

    /** Photo metadata for the dashboard. Organization scoped. */
    getMetadata: orgProtectedProcedure
      .input(fileIdInputSchema)
      .query(async ({ input, ctx }) => {
        const fileRecord = await ctx.db.query.fileUpload.findFirst({
          where: (file, { and, eq, like }) =>
            and(
              eq(file.id, input.fileId),
              eq(file.organizationId, ctx.orgId),
              like(file.storedPath, PHOTO_QUOTA_LIKE_PATTERN),
            ),
          columns: {
            id: true,
            originalName: true,
            mimeType: true,
            fileSize: true,
            downloadCount: true,
            createdAt: true,
            expiresAt: true,
            isDeleted: true,
            storedPath: true,
          },
        });

        if (!fileRecord) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Photo not found",
          });
        }

        // Include the short-lived view URL here so response rendering needs
        // one request per photo instead of a separate getViewUrl round trip.
        const viewUrl = fileRecord.isDeleted
          ? null
          : await deps.fileStorageService.getPlaybackUrl({
              storedPath: fileRecord.storedPath,
              expiresInSeconds: PHOTO_VIEW_URL_EXPIRES_IN_SECONDS,
            });

        return {
          id: fileRecord.id,
          originalName: fileRecord.originalName,
          mimeType: fileRecord.mimeType,
          fileSize: fileRecord.fileSize,
          downloadCount: fileRecord.downloadCount,
          uploadedAt: fileRecord.createdAt,
          expiresAt: fileRecord.expiresAt,
          isDeleted: fileRecord.isDeleted,
          viewUrl,
        };
      }),

    /** Short-lived inline view URL. Does not touch download counters. */
    getViewUrl: orgProtectedProcedure
      .input(fileIdInputSchema)
      .query(async ({ input, ctx }) => {
        const fileRecord = await ctx.db.query.fileUpload.findFirst({
          where: (file, { and, eq, like }) =>
            and(
              eq(file.id, input.fileId),
              eq(file.organizationId, ctx.orgId),
              eq(file.isDeleted, false),
              like(file.storedPath, PHOTO_QUOTA_LIKE_PATTERN),
            ),
          columns: { id: true, storedPath: true },
        });

        if (!fileRecord) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Photo not found",
          });
        }

        const viewUrl = await deps.fileStorageService.getPlaybackUrl({
          storedPath: fileRecord.storedPath,
          expiresInSeconds: PHOTO_VIEW_URL_EXPIRES_IN_SECONDS,
        });

        return {
          viewUrl,
          expiresIn: PHOTO_VIEW_URL_EXPIRES_IN_SECONDS,
        };
      }),

    /** Soft-delete a photo and free its organization quota. */
    delete: orgPermissionProcedure({ response: ["delete"] })
      .input(fileIdInputSchema)
      .mutation(async ({ input, ctx }) => {
        const fileRecord = await ctx.db.query.fileUpload.findFirst({
          where: (file, { and, eq, like }) =>
            and(
              eq(file.id, input.fileId),
              eq(file.organizationId, ctx.orgId),
              eq(file.isDeleted, false),
              like(file.storedPath, PHOTO_QUOTA_LIKE_PATTERN),
            ),
          columns: {
            id: true,
            storedPath: true,
            thumbnailPath: true,
            originalName: true,
          },
        });

        if (!fileRecord) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Photo not found",
          });
        }

        await ctx.db
          .update(fileUpload)
          .set({ isDeleted: true, updatedAt: new Date() })
          .where(
            and(
              eq(fileUpload.id, fileRecord.id),
              eq(fileUpload.organizationId, ctx.orgId),
            ),
          );

        try {
          await deps.fileStorageService.deleteFile(fileRecord.storedPath);
        } catch (error) {
          // The row is already hidden from respondents; storage cleanup can be
          // retried by the existing orphan cleanup job.
          console.error("Failed to delete photo from storage:", error);
        }

        if (fileRecord.thumbnailPath) {
          try {
            await deps.fileStorageService.deleteFile(fileRecord.thumbnailPath);
          } catch (error) {
            console.error(
              "Failed to delete photo thumbnail from storage:",
              error,
            );
          }
        }

        await deps.analytics.track("photo:delete", {
          distinctId: ctx.userId,
          properties: {
            fileId: fileRecord.id,
            organizationId: ctx.orgId,
            fileName: fileRecord.originalName,
          },
        });

        return { success: true };
      }),
  });
}
