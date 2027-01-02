import { analytics } from "@convoform/analytics";
import { and, eq, gte, lt, notLike, sql, sum } from "@convoform/db";
import { fileUpload } from "@convoform/db/src/schema";
import { featureFlagService } from "@convoform/feature-flags";
import { BETA_LIMITS, fileStorageService } from "@convoform/file-storage";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";

import { enforceRateLimit } from "@convoform/rate-limiter";
import { assertConversationToken } from "../lib/conversationToken";
import { assertFormAcceptingResponses } from "../lib/formAccess";
import { PublicError, describeErrorForLog } from "../lib/publicError";
import { trackUploadFailure } from "../lib/uploadFailureTracking";
import {
  MAX_DOCUMENT_BASE64_LENGTH,
  decodeUploadedDocument,
} from "../lib/uploadedDocument";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { publicProcedure } from "../procedures/publicProcedure";
import { createTRPCRouter } from "../trpc";

const uploadFileInputSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileType: z.enum(BETA_LIMITS.ALLOWED_MIME_TYPES),
  fileSize: z.number().min(1).max(BETA_LIMITS.MAX_FILE_SIZE),
  fileBuffer: z.string().max(MAX_DOCUMENT_BASE64_LENGTH), // Base64 encoded
  conversationId: z.string().min(1),
});

const getDownloadUrlInputSchema = z.object({
  fileId: z.string().min(1),
});

const deleteFileInputSchema = z.object({
  fileId: z.string().min(1),
});

const getFileMetadataInputSchema = z.object({
  fileId: z.string().min(1),
});

export const fileUploadRouter = createTRPCRouter({
  // Upload a new file (authenticated)
  uploadFile: publicProcedure
    .input(uploadFileInputSchema)
    .use(trackUploadFailure(analytics, "file", "upload"))
    .mutation(async ({ input, ctx }) => {
      const { fileName, fileType, fileSize, fileBuffer, conversationId } =
        input;

      await assertConversationToken(ctx.headers, conversationId);

      const existConversation = await ctx.db.query.conversation.findFirst({
        where: (conv, { eq }) => eq(conv.id, conversationId),
      });

      if (!existConversation) {
        throw new PublicError("Conversation not found");
      }

      if (existConversation.finishedAt) {
        throw new PublicError("Conversation is no longer in progress");
      }

      await assertFormAcceptingResponses(ctx, existConversation);

      const hasUploadField = existConversation.formFieldResponses.some(
        (field) => field.fieldConfiguration?.inputType === "fileUpload",
      );
      if (!hasUploadField) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This form does not ask for a file",
        });
      }

      await enforceRateLimit.FILE_UPLOAD(conversationId);

      const buffer = decodeUploadedDocument({ fileBuffer, fileSize, fileType });

      const organizationId = existConversation.organizationId;
      const formId = existConversation.formId;

      // Check if file upload beta is enabled for this organization
      const isFileUploadEnabled = await featureFlagService.isFeatureEnabled(
        "file-upload-beta",
        {
          distinctId: "unknown",
          organizationId: organizationId,
          groupType: "organization",
          groupKey: organizationId,
        },
      );

      if (!isFileUploadEnabled) {
        throw new PublicError(
          "File upload feature is not available. Please contact support to enable beta access.",
          { cause: { errorType: "feature_disabled" } },
        );
      }

      // Check current organization storage usage
      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const storageUsage = await ctx.db
        .select({
          totalSize: sum(fileUpload.fileSize),
        })
        .from(fileUpload)
        .where(
          and(
            eq(fileUpload.organizationId, organizationId),
            eq(fileUpload.isDeleted, false),
            gte(fileUpload.createdAt, currentMonth),
            notLike(fileUpload.mimeType, "video/%"),
            notLike(fileUpload.storedPath, "photos/%"),
          ),
        );

      const currentStorageUsed = Number(storageUsage[0]?.totalSize || 0);

      // Check if adding this file would exceed storage limit
      if (currentStorageUsed + fileSize > BETA_LIMITS.MAX_STORAGE_PER_ORG) {
        const remainingStorage =
          BETA_LIMITS.MAX_STORAGE_PER_ORG - currentStorageUsed;
        throw new PublicError(
          `Storage limit exceeded. Organization has ${Math.round(remainingStorage / (1024 * 1024))}MB remaining of ${BETA_LIMITS.MAX_STORAGE_PER_ORG / (1024 * 1024)}MB limit.`,
          { cause: { errorType: "storage_limit_exceeded" } },
        );
      }

      // Check files per response limit (if conversationId provided)
      if (conversationId) {
        const existingFiles = await ctx.db
          .select({ count: sql<number>`count(*)` })
          .from(fileUpload)
          .where(
            and(
              eq(fileUpload.conversationId, conversationId),
              eq(fileUpload.isDeleted, false),
              notLike(fileUpload.mimeType, "video/%"),
              notLike(fileUpload.storedPath, "photos/%"),
            ),
          );

        const fileCount = Number(existingFiles[0]?.count || 0);
        if (fileCount >= BETA_LIMITS.MAX_FILES_PER_RESPONSE) {
          throw new PublicError(
            `Maximum ${BETA_LIMITS.MAX_FILES_PER_RESPONSE} file(s) per response allowed.`,
            { cause: { errorType: "file_count_exceeded" } },
          );
        }
      }

      try {
        // Upload to R2 storage
        const uploadResult = await fileStorageService.uploadFile({
          file: {
            name: fileName,
            type: fileType,
            size: fileSize,
            buffer: buffer,
          },
          organizationId,
          formId,
          conversationId,
        });

        // Save file metadata to database
        const [savedFileUpload] = await ctx.db
          .insert(fileUpload)
          .values({
            originalName: uploadResult.originalName,
            storedName: uploadResult.storedName,
            storedPath: uploadResult.storedPath,
            mimeType: uploadResult.mimeType,
            fileSize: uploadResult.fileSize,
            organizationId,
            formId,
            conversationId: conversationId || null,
            expiresAt: uploadResult.expiresAt,
            isDeleted: false,
            downloadCount: 0,
          })
          .returning();

        if (!savedFileUpload) {
          // If database save fails, try to clean up uploaded file
          try {
            await fileStorageService.deleteFile(uploadResult.storedPath);
          } catch (cleanupError) {
            console.error(
              "Failed to cleanup file after database error:",
              cleanupError,
            );
          }
          throw new PublicError("Failed to save file metadata");
        }

        await analytics.track("fileUpload:create", {
          distinctId: ctx.auth.userId ?? undefined,
          properties: {
            fileId: savedFileUpload.id,
            organizationId,
            formId,
            conversationId,
            fileSize,
            mimeType: fileType,
          },
        });

        return {
          fileId: savedFileUpload.id,
          fileName: savedFileUpload.originalName,
          fileSize: savedFileUpload.fileSize,
          mimeType: savedFileUpload.mimeType,
          uploadedAt: savedFileUpload.createdAt,
        };
      } catch (uploadError) {
        console.error("File upload error:", describeErrorForLog(uploadError));
        throw new PublicError("Could not upload the file. Please try again.", {
          cause: { errorType: "storage_error" },
        });
      }
    }),

  // Get secure download URL for a file
  getDownloadUrl: orgProtectedProcedure
    .input(getDownloadUrlInputSchema)
    .mutation(async ({ input, ctx }) => {
      const { fileId } = input;

      // Find file and verify ownership
      const fileRecord = await ctx.db.query.fileUpload.findFirst({
        where: (file, { eq, and }) =>
          and(
            eq(file.id, fileId),
            eq(file.organizationId, ctx.auth.orgId),
            eq(file.isDeleted, false),
          ),
        columns: {
          id: true,
          storedPath: true,
          fileSize: true,
          expiresAt: true,
          downloadCount: true,
        },
      });

      if (!fileRecord) {
        throw new PublicError("File not found or access denied");
      }

      // Check if file has expired
      if (fileRecord.expiresAt && new Date() > fileRecord.expiresAt) {
        throw new PublicError("File has expired");
      }

      // Check organization bandwidth usage for current month
      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      const nextMonth = new Date(currentMonth);
      nextMonth.setMonth(nextMonth.getMonth() + 1);

      const bandwidthUsage = await ctx.db
        .select({
          totalDownloaded: sum(
            sql<number>`${fileUpload.fileSize} * ${fileUpload.downloadCount}`,
          ),
        })
        .from(fileUpload)
        .where(
          and(
            eq(fileUpload.organizationId, ctx.auth.orgId),
            gte(fileUpload.lastDownloadedAt, currentMonth),
            lt(fileUpload.lastDownloadedAt, nextMonth),
            notLike(fileUpload.mimeType, "video/%"),
            notLike(fileUpload.storedPath, "photos/%"),
          ),
        );

      const currentBandwidthUsed = Number(
        bandwidthUsage[0]?.totalDownloaded || 0,
      );

      // Check if download would exceed bandwidth limit
      if (
        currentBandwidthUsed + fileRecord.fileSize >
        BETA_LIMITS.MAX_BANDWIDTH_PER_MONTH
      ) {
        const remainingBandwidth =
          BETA_LIMITS.MAX_BANDWIDTH_PER_MONTH - currentBandwidthUsed;
        throw new PublicError(
          `Bandwidth limit exceeded. Organization has ${Math.round(remainingBandwidth / (1024 * 1024))}MB remaining of ${BETA_LIMITS.MAX_BANDWIDTH_PER_MONTH / (1024 * 1024 * 1024)}GB monthly limit.`,
        );
      }

      try {
        // Generate secure download URL (valid for 15 minutes)
        const downloadUrl = await fileStorageService.getDownloadUrl({
          storedPath: fileRecord.storedPath,
          expiresInSeconds: 900, // 15 minutes
        });

        // Update download count and last downloaded timestamp
        await ctx.db
          .update(fileUpload)
          .set({
            downloadCount: fileRecord.downloadCount + 1,
            lastDownloadedAt: new Date(),
          })
          .where(eq(fileUpload.id, fileId));

        await ctx.analytics.track("fileUpload:view", {
          distinctId: ctx.userId,
          properties: {
            fileId,
            organizationId: ctx.auth.orgId,
            fileSize: fileRecord.fileSize,
          },
        });

        return {
          downloadUrl,
          expiresIn: 900, // seconds
        };
      } catch (error) {
        console.error("Failed to generate download URL:", error);
        throw new PublicError("Failed to generate download URL");
      }
    }),

  // Get file metadata for display
  getFileMetadata: orgProtectedProcedure
    .input(getFileMetadataInputSchema)
    .query(async ({ input, ctx }) => {
      const { fileId } = input;

      // Find file and verify ownership
      const fileRecord = await ctx.db.query.fileUpload.findFirst({
        where: (file, { eq, and }) =>
          and(
            eq(file.id, fileId),
            eq(file.organizationId, ctx.orgId),
            eq(file.isDeleted, false),
          ),
        columns: {
          id: true,
          originalName: true,
          mimeType: true,
          fileSize: true,
          expiresAt: true,
          downloadCount: true,
          createdAt: true,
        },
      });

      if (!fileRecord) {
        throw new PublicError("File not found or access denied");
      }

      return {
        id: fileRecord.id,
        originalName: fileRecord.originalName,
        mimeType: fileRecord.mimeType,
        fileSize: fileRecord.fileSize,
        expiresAt: fileRecord.expiresAt,
        downloadCount: fileRecord.downloadCount,
        uploadedAt: fileRecord.createdAt,
      };
    }),

  // Delete a file
  deleteFile: orgPermissionProcedure({ response: ["delete"] })
    .input(deleteFileInputSchema)
    .mutation(async ({ input, ctx }) => {
      const { fileId } = input;
      const organizationId = ctx.orgId;

      // Find file and verify ownership
      const fileRecord = await ctx.db.query.fileUpload.findFirst({
        where: (file, { eq, and }) =>
          and(
            eq(file.id, fileId),
            eq(file.organizationId, organizationId),
            eq(file.isDeleted, false),
          ),
        columns: {
          id: true,
          storedPath: true,
          originalName: true,
        },
      });

      if (!fileRecord) {
        throw new PublicError("File not found or access denied");
      }

      try {
        // Mark as deleted in database first
        const [deletedFile] = await ctx.db
          .update(fileUpload)
          .set({
            isDeleted: true,
            updatedAt: new Date(),
          })
          .where(eq(fileUpload.id, fileId))
          .returning();

        if (!deletedFile) {
          throw new PublicError("Failed to delete file record");
        }

        // Try to delete from R2 storage (non-blocking)
        fileStorageService.deleteFile(fileRecord.storedPath).catch((error) => {
          console.error("Failed to delete file from storage:", error);
          // File is marked as deleted in DB, so this is not critical
        });

        await ctx.analytics.track("fileUpload:delete", {
          distinctId: ctx.userId,
          properties: {
            fileId,
            organizationId,
            fileName: fileRecord.originalName,
          },
        });

        return {
          success: true,
          message: "File deleted successfully",
        };
      } catch (error) {
        console.error("Failed to delete file:", error);
        throw new PublicError("Failed to delete file");
      }
    }),

  // Get organization file upload statistics
  getOrganizationStats: orgProtectedProcedure.query(async ({ ctx }) => {
    const organizationId = ctx.orgId;

    const currentMonth = new Date();
    currentMonth.setDate(1);
    currentMonth.setHours(0, 0, 0, 0);

    // Get storage usage
    const storageStats = await ctx.db
      .select({
        totalFiles: sql<number>`count(*)`,
        totalSize: sum(fileUpload.fileSize),
      })
      .from(fileUpload)
      .where(
        and(
          eq(fileUpload.organizationId, organizationId),
          eq(fileUpload.isDeleted, false),
          notLike(fileUpload.mimeType, "video/%"),
          notLike(fileUpload.storedPath, "photos/%"),
        ),
      );

    // Get bandwidth usage for current month
    const bandwidthStats = await ctx.db
      .select({
        totalDownloads: sum(fileUpload.downloadCount),
        totalBandwidth: sum(
          sql<number>`${fileUpload.fileSize} * ${fileUpload.downloadCount}`,
        ),
      })
      .from(fileUpload)
      .where(
        and(
          eq(fileUpload.organizationId, organizationId),
          gte(fileUpload.lastDownloadedAt, currentMonth),
          notLike(fileUpload.mimeType, "video/%"),
          notLike(fileUpload.storedPath, "photos/%"),
        ),
      );

    const totalFiles = Number(storageStats[0]?.totalFiles || 0);
    const totalStorageUsed = Number(storageStats[0]?.totalSize || 0);
    const totalDownloads = Number(bandwidthStats[0]?.totalDownloads || 0);
    const totalBandwidthUsed = Number(bandwidthStats[0]?.totalBandwidth || 0);

    return {
      storage: {
        used: totalStorageUsed,
        limit: BETA_LIMITS.MAX_STORAGE_PER_ORG,
        usagePercent: Math.round(
          (totalStorageUsed / BETA_LIMITS.MAX_STORAGE_PER_ORG) * 100,
        ),
        fileCount: totalFiles,
      },
      bandwidth: {
        used: totalBandwidthUsed,
        limit: BETA_LIMITS.MAX_BANDWIDTH_PER_MONTH,
        usagePercent: Math.round(
          (totalBandwidthUsed / BETA_LIMITS.MAX_BANDWIDTH_PER_MONTH) * 100,
        ),
        downloadCount: totalDownloads,
      },
      limits: {
        maxFileSize: BETA_LIMITS.MAX_FILE_SIZE,
        maxFilesPerResponse: BETA_LIMITS.MAX_FILES_PER_RESPONSE,
        retentionDays: BETA_LIMITS.RETENTION_DAYS,
        allowedTypes: BETA_LIMITS.ALLOWED_MIME_TYPES,
      },
    };
  }),
});
