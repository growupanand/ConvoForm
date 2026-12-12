import { analytics } from "@convoform/analytics";
import { and, eq, like, sql, sum } from "@convoform/db";
import {
  VIDEO_LIMITS,
  type VideoInputConfigSchema,
  fileUpload,
  getThumbnailFileExtension,
  getVideoFileExtension,
  isAllowedThumbnailMimeType,
  isAllowedVideoMimeType,
  normalizeVideoMimeType,
} from "@convoform/db/src/schema";
import {
  type VideoUploadUrlResult,
  fileStorageService,
  isValidImageMagicBytes,
  isValidVideoMagicBytes,
} from "@convoform/file-storage";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";

import { assertConversationToken } from "../lib/conversationToken";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { publicProcedure } from "../procedures/publicProcedure";
import { type TRPCContext, createTRPCRouter } from "../trpc";

const DURATION_TOLERANCE_SECONDS = 2;

const thumbnailUploadInputSchema = z.object({
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().min(1).max(VIDEO_LIMITS.MAX_THUMBNAIL_SIZE),
});

const createUploadInputSchema = z.object({
  conversationId: z.string().min(1),
  fieldId: z.string().min(1),
  /**
   * `MediaRecorder` reports types such as `video/webm;codecs=vp9,opus`. The
   * codec parameter is stripped before validation and signing.
   */
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().min(1),
  durationSeconds: z.number().int().min(1).max(600),
  /** Optional poster generated from the local blob before uploading. */
  thumbnail: thumbnailUploadInputSchema.optional(),
});

const completeUploadInputSchema = z.object({
  conversationId: z.string().min(1),
  fieldId: z.string().min(1),
  key: z.string().min(1).max(500),
  durationSeconds: z.number().int().min(1).max(600),
  thumbnailKey: z.string().min(1).max(500).optional(),
});

const fileIdInputSchema = z.object({ fileId: z.string().min(1) });

async function getVideoStorageUsed(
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
        like(fileUpload.mimeType, "video/%"),
      ),
    );

  return Number(result?.total ?? 0);
}

function getVideoField(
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

  if (!field || field.fieldConfiguration.inputType !== "video") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This question does not accept a video",
    });
  }

  return {
    ...field,
    inputConfiguration: field.fieldConfiguration
      .inputConfiguration as VideoInputConfigSchema,
  };
}

function assertVideoDuration(
  inputConfiguration: VideoInputConfigSchema,
  durationSeconds: number,
) {
  const maxDuration =
    inputConfiguration.maxDurationSeconds + DURATION_TOLERANCE_SECONDS;

  if (durationSeconds > maxDuration) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This video is longer than the form allows",
    });
  }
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

async function deletePendingObjectQuietly(key: string) {
  try {
    await fileStorageService.deleteFile(key);
  } catch (error) {
    console.error("Failed to delete rejected pending upload:", error);
  }
}

export const videoRouter = createTRPCRouter({
  /**
   * Step 1: validate the request and return a presigned PUT. Nothing is
   * written to our database here; the browser uploads straight to R2.
   */
  createUpload: publicProcedure
    .input(createUploadInputSchema)
    .mutation(async ({ input, ctx }) => {
      await assertConversationToken(ctx.headers, input.conversationId);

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

      const field = getVideoField(conversation, input.fieldId);

      if (!isAllowedVideoMimeType(input.mimeType)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Unsupported video format. Please record again.",
        });
      }

      if (
        input.sizeBytes > VIDEO_LIMITS.MAX_FILE_SIZE ||
        input.sizeBytes < 1 ||
        !Number.isInteger(input.sizeBytes)
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This video is too large. Try a shorter clip.",
        });
      }

      assertVideoDuration(field.inputConfiguration, input.durationSeconds);

      await enforceRateLimit.VIDEO_UPLOAD(
        input.conversationId,
        "Too many upload attempts. Please wait a moment and try again.",
      );

      const usedBytes = await getVideoStorageUsed(
        ctx.db,
        conversation.organizationId,
      );

      if (usedBytes + input.sizeBytes > VIDEO_LIMITS.MAX_STORAGE_PER_ORG) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "This form can't accept videos right now. Please contact the form owner.",
        });
      }

      const upload = await fileStorageService.createVideoUploadUrl({
        organizationId: conversation.organizationId,
        formId: conversation.formId,
        conversationId: conversation.id,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
      });

      let thumbnail: VideoUploadUrlResult | null = null;
      if (input.thumbnail) {
        try {
          thumbnail = await fileStorageService.createVideoThumbnailUploadUrl({
            organizationId: conversation.organizationId,
            formId: conversation.formId,
            conversationId: conversation.id,
            mimeType: input.thumbnail.mimeType,
            sizeBytes: input.thumbnail.sizeBytes,
          });
        } catch (error) {
          // The poster is optional; never block the video on it.
          console.warn("Skipping video thumbnail upload:", error);
        }
      }

      await analytics.track("video:create", {
        distinctId: ctx.auth.userId ?? undefined,
        properties: {
          organizationId: conversation.organizationId,
          formId: conversation.formId,
          conversationId: conversation.id,
          fieldId: field.id,
          mimeType: normalizeVideoMimeType(input.mimeType),
          fileSize: input.sizeBytes,
          durationSeconds: input.durationSeconds,
          hasThumbnail: Boolean(thumbnail),
        },
      });

      return { ...upload, thumbnail };
    }),

  /**
   * Step 3: verify the uploaded object, copy it out of `video-pending/`, and
   * insert the FileUpload row. The pending object never counts as an answer.
   */
  completeUpload: publicProcedure
    .input(completeUploadInputSchema)
    .mutation(async ({ input, ctx }) => {
      await assertConversationToken(ctx.headers, input.conversationId);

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

      const field = getVideoField(conversation, input.fieldId);
      assertVideoDuration(field.inputConfiguration, input.durationSeconds);

      if (!conversation.metaData?.isOwnerPreview) {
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

      const expectedPrefix = fileStorageService.getVideoPendingPrefix({
        organizationId: conversation.organizationId,
        formId: conversation.formId,
        conversationId: conversation.id,
      });

      if (!input.key.startsWith(`${expectedPrefix}/`)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid video upload",
        });
      }

      const pendingFileName = input.key.slice(expectedPrefix.length + 1);
      if (!/^[a-zA-Z0-9_-]{8,128}\.(mp4|webm|mov)$/.test(pendingFileName)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid video upload",
        });
      }

      const finalKey = fileStorageService.getFinalVideoKey(input.key);

      const existingFile = await ctx.db.query.fileUpload.findFirst({
        where: (file, { and, eq }) =>
          and(eq(file.storedPath, finalKey), eq(file.isDeleted, false)),
        columns: { id: true },
      });

      if (existingFile) {
        return { fileId: existingFile.id };
      }

      const head = await fileStorageService.headObject(input.key);
      if (!head) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "The video upload did not finish. Please try again.",
        });
      }

      const mimeType = normalizeVideoMimeType(head.contentType);
      const extension = getVideoFileExtension(mimeType);

      if (
        !isAllowedVideoMimeType(mimeType) ||
        extension !== pendingFileName.split(".").pop() ||
        head.contentLength < 1 ||
        head.contentLength > VIDEO_LIMITS.MAX_FILE_SIZE
      ) {
        await deletePendingObjectQuietly(input.key);
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That video could not be accepted. Please record again.",
        });
      }

      try {
        const magicBytes = await fileStorageService.readObjectPrefix(
          input.key,
          32,
        );

        if (!isValidVideoMagicBytes(magicBytes, mimeType)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That video could not be accepted. Please record again.",
          });
        }
      } catch (error) {
        await deletePendingObjectQuietly(input.key);
        if (error instanceof TRPCError) {
          throw error;
        }
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That video could not be accepted. Please record again.",
        });
      }

      let pendingThumbnailKey: string | null = null;
      let finalThumbnailKey: string | null = null;

      if (input.thumbnailKey) {
        const thumbnailFileName = input.thumbnailKey.slice(
          expectedPrefix.length + 1,
        );
        const isThumbnailKeyValid =
          input.thumbnailKey.startsWith(`${expectedPrefix}/`) &&
          /^[a-zA-Z0-9_-]{8,128}\.(jpg|webp)$/.test(thumbnailFileName);

        if (!isThumbnailKeyValid) {
          // Never delete a key we did not just validate: it could belong to
          // another conversation or even be the video itself.
          console.warn("Ignoring invalid video thumbnail key");
        } else {
          try {
            const thumbnailHead = await fileStorageService.headObject(
              input.thumbnailKey,
            );
            const thumbnailMimeType = normalizeVideoMimeType(
              thumbnailHead?.contentType,
            );

            if (
              !thumbnailHead ||
              !isAllowedThumbnailMimeType(thumbnailMimeType) ||
              getThumbnailFileExtension(thumbnailMimeType) !==
                thumbnailFileName.split(".").pop() ||
              thumbnailHead.contentLength < 1 ||
              thumbnailHead.contentLength > VIDEO_LIMITS.MAX_THUMBNAIL_SIZE
            ) {
              throw new Error("Invalid thumbnail metadata");
            }

            const thumbnailBytes = await fileStorageService.readObjectPrefix(
              input.thumbnailKey,
              16,
            );

            if (!isValidImageMagicBytes(thumbnailBytes, thumbnailMimeType)) {
              throw new Error("Invalid thumbnail signature");
            }

            pendingThumbnailKey = input.thumbnailKey;
            finalThumbnailKey = fileStorageService.getFinalVideoKey(
              input.thumbnailKey,
            );
          } catch (error) {
            // The poster is optional. Drop a bad pending poster but keep the
            // video upload alive.
            console.warn("Ignoring invalid video thumbnail:", error);
            await deletePendingObjectQuietly(input.thumbnailKey);
          }
        }
      }

      const usedBytes = await getVideoStorageUsed(
        ctx.db,
        conversation.organizationId,
      );

      if (usedBytes + head.contentLength > VIDEO_LIMITS.MAX_STORAGE_PER_ORG) {
        await deletePendingObjectQuietly(input.key);
        if (pendingThumbnailKey) {
          await deletePendingObjectQuietly(pendingThumbnailKey);
        }
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "This form can't accept videos right now. Please contact the form owner.",
        });
      }

      let copied = false;
      let copiedThumbnail = false;

      try {
        await fileStorageService.copyObject(input.key, finalKey);
        copied = true;
        await deletePendingObjectQuietly(input.key);

        if (pendingThumbnailKey && finalThumbnailKey) {
          try {
            await fileStorageService.copyObject(
              pendingThumbnailKey,
              finalThumbnailKey,
            );
            copiedThumbnail = true;
            await deletePendingObjectQuietly(pendingThumbnailKey);
          } catch (error) {
            console.warn("Failed to copy video thumbnail:", error);
            finalThumbnailKey = null;
            await deletePendingObjectQuietly(pendingThumbnailKey);
          }
        }

        const originalName = `video-${sanitizeName(field.fieldName)}.${extension}`;
        const [savedFile] = await ctx.db
          .insert(fileUpload)
          .values({
            originalName,
            storedName: finalKey.split("/").pop() ?? originalName,
            storedPath: finalKey,
            thumbnailPath: finalThumbnailKey,
            mimeType,
            fileSize: head.contentLength,
            organizationId: conversation.organizationId,
            formId: conversation.formId,
            conversationId: conversation.id,
            expiresAt: null,
            durationSeconds: input.durationSeconds,
            isDeleted: false,
            downloadCount: 0,
          })
          .returning();

        if (!savedFile) {
          throw new Error("Failed to save video metadata");
        }

        await analytics.track("video:complete", {
          distinctId: ctx.auth.userId ?? undefined,
          properties: {
            fileId: savedFile.id,
            organizationId: conversation.organizationId,
            formId: conversation.formId,
            conversationId: conversation.id,
            fieldId: field.id,
            mimeType,
            fileSize: savedFile.fileSize,
            durationSeconds: input.durationSeconds,
            hasThumbnail: copiedThumbnail,
          },
        });

        return { fileId: savedFile.id };
      } catch (error) {
        if (copied) {
          await deletePendingObjectQuietly(finalKey);
        }
        if (copiedThumbnail && finalThumbnailKey) {
          await deletePendingObjectQuietly(finalThumbnailKey);
        }
        console.error("Video completion error:", error);

        if (error instanceof TRPCError) {
          throw error;
        }

        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Could not save the video. Please try again.",
        });
      }
    }),

  /** Video metadata for the dashboard player. Organization scoped. */
  getMetadata: orgProtectedProcedure
    .input(fileIdInputSchema)
    .query(async ({ input, ctx }) => {
      const fileRecord = await ctx.db.query.fileUpload.findFirst({
        where: (file, { and, eq, like }) =>
          and(
            eq(file.id, input.fileId),
            eq(file.organizationId, ctx.orgId),
            like(file.mimeType, "video/%"),
          ),
        columns: {
          id: true,
          originalName: true,
          mimeType: true,
          fileSize: true,
          durationSeconds: true,
          downloadCount: true,
          createdAt: true,
          expiresAt: true,
          isDeleted: true,
          thumbnailPath: true,
        },
      });

      if (!fileRecord) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Video not found",
        });
      }

      return {
        id: fileRecord.id,
        originalName: fileRecord.originalName,
        mimeType: fileRecord.mimeType,
        fileSize: fileRecord.fileSize,
        durationSeconds: fileRecord.durationSeconds,
        downloadCount: fileRecord.downloadCount,
        uploadedAt: fileRecord.createdAt,
        expiresAt: fileRecord.expiresAt,
        isDeleted: fileRecord.isDeleted,
        thumbnailUrl: fileRecord.thumbnailPath
          ? await fileStorageService.getThumbnailUrl(fileRecord.thumbnailPath)
          : null,
      };
    }),

  /** Short-lived inline playback URL. Does not touch download counters. */
  getPlaybackUrl: orgProtectedProcedure
    .input(fileIdInputSchema)
    .query(async ({ input, ctx }) => {
      const fileRecord = await ctx.db.query.fileUpload.findFirst({
        where: (file, { and, eq, like }) =>
          and(
            eq(file.id, input.fileId),
            eq(file.organizationId, ctx.orgId),
            eq(file.isDeleted, false),
            like(file.mimeType, "video/%"),
          ),
        columns: { id: true, storedPath: true },
      });

      if (!fileRecord) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Video not found",
        });
      }

      const playbackUrl = await fileStorageService.getPlaybackUrl({
        storedPath: fileRecord.storedPath,
      });

      return {
        playbackUrl,
        expiresIn: VIDEO_LIMITS.PLAYBACK_URL_EXPIRES_IN_SECONDS,
      };
    }),

  /** Explicit download. Counts as a download, not against document bandwidth. */
  getDownloadUrl: orgProtectedProcedure
    .input(fileIdInputSchema)
    .mutation(async ({ input, ctx }) => {
      const fileRecord = await ctx.db.query.fileUpload.findFirst({
        where: (file, { and, eq, like }) =>
          and(
            eq(file.id, input.fileId),
            eq(file.organizationId, ctx.orgId),
            eq(file.isDeleted, false),
            like(file.mimeType, "video/%"),
          ),
        columns: {
          id: true,
          storedPath: true,
          downloadCount: true,
        },
      });

      if (!fileRecord) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Video not found",
        });
      }

      const downloadUrl = await fileStorageService.getDownloadUrl({
        storedPath: fileRecord.storedPath,
        expiresInSeconds: 15 * 60,
      });

      await ctx.db
        .update(fileUpload)
        .set({
          downloadCount: sql`${fileUpload.downloadCount} + 1`,
          lastDownloadedAt: new Date(),
        })
        .where(eq(fileUpload.id, fileRecord.id));

      return { downloadUrl, expiresIn: 15 * 60 };
    }),

  /** Soft-delete a video and free its organization quota. */
  delete: orgProtectedProcedure
    .input(fileIdInputSchema)
    .mutation(async ({ input, ctx }) => {
      const fileRecord = await ctx.db.query.fileUpload.findFirst({
        where: (file, { and, eq, like }) =>
          and(
            eq(file.id, input.fileId),
            eq(file.organizationId, ctx.orgId),
            eq(file.isDeleted, false),
            like(file.mimeType, "video/%"),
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
          message: "Video not found",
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
        await fileStorageService.deleteFile(fileRecord.storedPath);
      } catch (error) {
        // The row is already hidden from respondents; storage cleanup can be
        // retried by the existing orphan cleanup job.
        console.error("Failed to delete video from storage:", error);
      }

      if (fileRecord.thumbnailPath) {
        try {
          await fileStorageService.deleteFile(fileRecord.thumbnailPath);
        } catch (error) {
          console.error(
            "Failed to delete video thumbnail from storage:",
            error,
          );
        }
      }

      await ctx.analytics.track("video:delete", {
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
