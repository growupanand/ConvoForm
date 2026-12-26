import { getDailyConversationLimit } from "@convoform/ai/src/byok/config";
import { FEATURE_NAMES, formatFileSize, getPlanLimit } from "@convoform/common";
import { and, count, eq, gte, like, notLike, sum } from "@convoform/db";
import {
  conversation,
  fileUpload,
  notOwnerPreview,
} from "@convoform/db/src/schema";
import { PHOTO_LIMITS } from "@convoform/db/src/schema/formFields/photo";
import { VIDEO_LIMITS } from "@convoform/db/src/schema/formFields/video";
import { getDailyResponseCount } from "../actions/conversation/conversationStartLimits";
import {
  getOrganizationAiSession,
  isOrgUsingByok,
} from "../lib/aiCredentials/organizationAi";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { createTRPCRouter } from "../trpc";

export const usageRouter = createTRPCRouter({
  getUsgae: orgProtectedProcedure.query(async ({ ctx }) => {
    // Get conversations count
    const [conversationsResult] = await ctx.db
      .select({ value: count() })
      .from(conversation)
      .where(
        and(
          eq(conversation.organizationId, ctx.orgId),
          notOwnerPreview(conversation),
        ),
      );
    if (!conversationsResult) {
      throw new Error("Failed to get conversations count");
    }

    // Get current month's start and end dates
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Get file storage usage for current month only, excluding videos and
    // photos. Both media types have their own all-time quotas below.
    const [storageResult] = await ctx.db
      .select({ value: sum(fileUpload.fileSize) })
      .from(fileUpload)
      .where(
        and(
          eq(fileUpload.organizationId, ctx.orgId),
          gte(fileUpload.createdAt, startOfMonth),
          notLike(fileUpload.mimeType, "video/%"),
          notLike(fileUpload.storedPath, "photos/%"),
        ),
      );

    // Video storage is all-time and only counts non-deleted rows.
    const [videoStorageResult] = await ctx.db
      .select({ value: sum(fileUpload.fileSize) })
      .from(fileUpload)
      .where(
        and(
          eq(fileUpload.organizationId, ctx.orgId),
          eq(fileUpload.isDeleted, false),
          like(fileUpload.mimeType, "video/%"),
        ),
      );

    // Photo storage is all-time and only counts non-deleted rows.
    const [photoStorageResult] = await ctx.db
      .select({ value: sum(fileUpload.fileSize) })
      .from(fileUpload)
      .where(
        and(
          eq(fileUpload.organizationId, ctx.orgId),
          eq(fileUpload.isDeleted, false),
          like(fileUpload.storedPath, "photos/%"),
        ),
      );

    const conversationsCount = conversationsResult.value;
    const storageUsed = Number(storageResult?.value || 0); // Convert to number, default to 0
    const videoStorageUsed = Number(videoStorageResult?.value || 0);
    const photoStorageUsed = Number(photoStorageResult?.value || 0);

    // An organization that runs on its own AI key has no response limits. The
    // storage limits below always apply.
    const isUsingOwnKey = isOrgUsingByok(
      await getOrganizationAiSession(ctx.orgId, ctx),
    );
    const dailyLimit = getDailyConversationLimit();

    return [
      {
        label: "Responses",
        value: conversationsCount,
        limit: isUsingOwnKey
          ? null
          : getPlanLimit("free", FEATURE_NAMES.FORM_RESPONSES),
        limitPeriod: "total",
        endsWithOwnKey: true,
      },
      ...(isUsingOwnKey || dailyLimit === -1
        ? []
        : [
            {
              label: "Responses today",
              value: await getDailyResponseCount(ctx.orgId, ctx),
              limit: dailyLimit,
              limitPeriod: "daily (UTC)",
              endsWithOwnKey: true,
            },
          ]),
      {
        label: "File Storage",
        value: storageUsed,
        readableValue: formatFileSize(storageUsed),
        limit: getPlanLimit("free", FEATURE_NAMES.FILE_STORAGE),
        readableLimit: formatFileSize(
          getPlanLimit("free", FEATURE_NAMES.FILE_STORAGE),
        ),
        limitPeriod: "monthly",
      },
      {
        label: "Video Storage",
        value: videoStorageUsed,
        readableValue: formatFileSize(videoStorageUsed),
        limit: VIDEO_LIMITS.MAX_STORAGE_PER_ORG,
        readableLimit: formatFileSize(VIDEO_LIMITS.MAX_STORAGE_PER_ORG),
        limitPeriod: "total",
      },
      {
        label: "Photo Storage",
        value: photoStorageUsed,
        readableValue: formatFileSize(photoStorageUsed),
        limit: PHOTO_LIMITS.MAX_STORAGE_PER_ORG,
        readableLimit: formatFileSize(PHOTO_LIMITS.MAX_STORAGE_PER_ORG),
        limitPeriod: "total",
      },
    ];
  }),
});
