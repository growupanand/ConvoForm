import { ACTIVE_CONVERSATION_WINDOW_MS, DEMO_FORM_ID } from "@convoform/common";
import { and, count, eq, inArray, sql } from "@convoform/db";
import {
  conversation,
  form,
  notOwnerPreview,
  restoreDateFields,
  updateConversationSchema,
} from "@convoform/db/src/schema";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";

import { getOneConversation } from "../actions/conversation";
import {
  getFormAnalytics,
  getQuestionAnswers,
} from "../actions/conversation/getFormAnalytics";
import { getOrganizationFormsCountByFormId } from "../actions/conversation/getOrganizationFormsCountByFormId";
import { handleWebsocketConversationStoppedInsights } from "../actions/conversation/handleWebsocketConversationStoppedInsights";
import {
  assertConversationToken,
  getVerifiedConversationToken,
} from "../lib/conversationToken";
import { authProtectedProcedure } from "../procedures/authProtectedProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { publicProcedure } from "../procedures/publicProcedure";
import { createTRPCRouter } from "../trpc";

export const conversationRouter = createTRPCRouter({
  getAll: authProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      if (!ctx.auth.orgId) {
        throw new Error("Organization ID is missing");
      }
      const existConversations = await ctx.db.query.conversation.findMany({
        where: (conversation, { eq, and }) =>
          and(
            eq(conversation.formId, input.formId),
            // biome-ignore lint/style/noNonNullAssertion: ignored
            eq(conversation.organizationId, ctx.auth.orgId!),
            notOwnerPreview(conversation),
          ),
        orderBy: (conversation, { desc }) => [desc(conversation.createdAt)],
      });

      const existConversationsFormatted = existConversations.map(
        (conversation) => {
          const formFieldResponses = conversation.formFieldResponses.map(
            (collection) => {
              if (collection.fieldConfiguration === undefined) {
                return collection;
              }

              return {
                ...collection,
                fieldConfiguration: restoreDateFields(
                  collection.fieldConfiguration,
                ),
              };
            },
          );
          return {
            ...conversation,
            formFieldResponses,
            transcript: conversation.transcript ?? [],
          };
        },
      );

      return existConversationsFormatted;
    }),

  getOne: publicProcedure
    .input(
      z.object({
        id: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      const conversationToken = await getVerifiedConversationToken(
        ctx.headers,
        input.id,
      );
      const organizationId = ctx.auth.orgId;

      if (
        !conversationToken &&
        !(ctx.auth.userId && typeof organizationId === "string")
      ) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "A valid conversation token is required",
        });
      }

      const result = await getOneConversation(input.id, ctx);

      if (!result) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      if (!conversationToken && result.organizationId !== organizationId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      return result;
    }),

  getCountByOrganizationId: orgProtectedProcedure
    .input(
      z.object({
        organizationId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      if (input.organizationId !== ctx.orgId) {
        throw forbiddenOrganization();
      }

      const [result] = await ctx.db
        .select({ value: count() })
        .from(conversation)
        .where(
          and(
            eq(conversation.organizationId, ctx.orgId),
            notOwnerPreview(conversation),
          ),
        );

      return result?.value;
    }),
  getOrganizationFormsCountByFormId: publicProcedure
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      return await getOrganizationFormsCountByFormId(input.formId, ctx);
    }),
  getFormResponsesData: authProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      if (!ctx.auth.orgId) {
        throw new Error("Organization ID is missing");
      }
      return await ctx.db.query.conversation.findMany({
        where: (conversation, { eq, and }) =>
          and(
            eq(conversation.formId, input.formId),
            // biome-ignore lint/style/noNonNullAssertion: ignored
            eq(conversation.organizationId, ctx.auth.orgId!),
            notOwnerPreview(conversation),
          ),
        orderBy: (conversation, { desc }) => [desc(conversation.createdAt)],
      });
    }),

  /**
   * Number of responses that already store an answer for one field. Used by the
   * editor to warn before a repeatable group loses its configuration.
   */
  getFormFieldResponseCount: orgProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1),
        fieldId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      const [result] = await ctx.db
        .select({
          value:
            sql<number>`count(*) filter (where exists (select 1 from unnest(${conversation.formFieldResponses}) as resp where resp->>'id' = ${input.fieldId} and resp->>'fieldValue' is not null))`.mapWith(
              Number,
            ),
        })
        .from(conversation)
        .where(
          and(
            eq(conversation.formId, input.formId),
            eq(conversation.organizationId, ctx.orgId),
            notOwnerPreview(conversation),
          ),
        );

      return result?.value ?? 0;
    }),

  getRecentResponses: authProtectedProcedure
    .input(
      z.object({
        take: z.number().int().positive(),
      }),
    )
    .query(async ({ input, ctx }) => {
      if (!ctx.auth.orgId) {
        throw new Error("Organization ID is missing");
      }
      return await ctx.db.query.conversation.findMany({
        where: (conversation, { eq, and }) =>
          and(
            // biome-ignore lint/style/noNonNullAssertion: ignored
            eq(conversation.organizationId, ctx.auth.orgId!),
            notOwnerPreview(conversation),
          ),
        orderBy: (conversation, { desc }) => [desc(conversation.createdAt)],
        limit: input.take,
        columns: {
          id: true,
          createdAt: true,
          name: true,
          formId: true,
        },
        with: {
          form: {
            columns: {
              name: true,
            },
          },
        },
      });
    }),

  updateInProgressStatus: publicProcedure
    .input(
      updateConversationSchema.pick({
        id: true,
        isInProgress: true,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await assertConversationToken(ctx.headers, input.id);

      const [result] = await ctx.db
        .update(conversation)
        .set({
          isInProgress: input.isInProgress,
          updatedAt: new Date(),
        })
        .where(eq(conversation.id, input.id))
        .returning();
      if (!result) {
        throw new Error("Failed to update conversation");
      }

      return result;
    }),

  getCountByFormIds: orgProtectedProcedure
    .input(
      z.object({
        formIds: z.array(z.string().min(1)),
      }),
    )
    .query(async ({ input, ctx }) => {
      const results = await ctx.db
        .select({
          id: form.id,
          conversationCount: count(conversation.id),
        })
        .from(form)
        .leftJoin(
          conversation,
          and(eq(form.id, conversation.formId), notOwnerPreview(conversation)),
        )
        .where(
          and(
            eq(form.organizationId, ctx.orgId),
            inArray(form.id, input.formIds),
          ),
        )
        .groupBy(form.id)
        .orderBy(form.createdAt);

      return results.map((row) => ({
        id: row.id,
        conversationCount: Number(row.conversationCount),
      }));
    }),
  stats: orgProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1).optional(),
      }),
    )
    .query(async ({ input, ctx }) => {
      const formId = input.formId;

      const filters = [
        eq(conversation.organizationId, ctx.orgId),
        notOwnerPreview(conversation),
      ];

      if (formId) {
        filters.push(eq(conversation.formId, formId));
      }

      const activeChannelWindowStart = new Date(
        Date.now() - ACTIVE_CONVERSATION_WINDOW_MS,
      );
      const isLiveConversation = sql`(
        ${conversation.finishedAt} is null
        and (
          ${conversation.isInProgress} = true
          or (
            ${conversation.channelType} is not null
            and ${conversation.channelType} <> ''
            and ${conversation.channelType} <> 'web'
            and ${conversation.updatedAt} > ${activeChannelWindowStart}
          )
        )
      )`;

      const [statsResult] = await ctx.db
        .select({
          totalCount: count(),
          finishedTotalCount: count(conversation.finishedAt),
          liveTotalCount:
            sql<number>`count(*) filter (where ${isLiveConversation})`.mapWith(
              Number,
            ),
          partialTotalCount:
            sql<number>`count(*) filter (where ${conversation.finishedAt} is null and not ${isLiveConversation})`.mapWith(
              Number,
            ),
        })
        .from(conversation)
        .where(and(...filters));

      if (!statsResult) {
        return {
          totalCount: 0,
          finishedTotalCount: 0,
          partialTotalCount: 0,
          liveTotalCount: 0,
        };
      }

      return {
        totalCount: Number(statsResult.totalCount),
        finishedTotalCount: Number(statsResult.finishedTotalCount),
        partialTotalCount: Number(statsResult.partialTotalCount),
        liveTotalCount: Number(statsResult.liveTotalCount),
      };
    }),
  /** Totals, drop-off and answers per question for one form's analytics page. */
  formAnalytics: orgProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .query(({ input, ctx }) => getFormAnalytics(input.formId, ctx)),
  questionAnswers: orgProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1),
        questionId: z.string().min(1),
      }),
    )
    .query(({ input, ctx }) => getQuestionAnswers(input, ctx)),
  getDemoFormResponses: publicProcedure
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      if (input.formId !== DEMO_FORM_ID) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Demo responses are only available for the demo form",
        });
      }

      const existConversations = await ctx.db.query.conversation.findMany({
        where: (conversation, { eq }) => eq(conversation.formId, DEMO_FORM_ID),
        orderBy: (conversation, { desc }) => [desc(conversation.createdAt)],
        limit: 20, // Limit to 20 most recent
        columns: {
          id: true,
          name: true,
          createdAt: true,
          updatedAt: true,
          finishedAt: true,
          isInProgress: true,
          channelType: true,
          formFieldResponses: true,
          metaData: true,
        },
      });

      return existConversations.map((row) => ({
        id: row.id,
        name: row.name,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        finishedAt: row.finishedAt,
        isInProgress: row.isInProgress,
        channelType: row.channelType,
        // The landing page only renders the answer values.
        formFieldResponses: row.formFieldResponses.map(({ fieldValue }) => ({
          fieldValue,
        })),
        // This list is public, so it stops at the country and device type. The
        // IP address, city and coordinates must never leave the server.
        country: row.metaData?.geoDetails?.country ?? null,
        deviceType: row.metaData?.userAgent?.device?.type ?? null,
        os: row.metaData?.userAgent?.os?.name ?? null,
        browser: row.metaData?.userAgent?.browser?.name ?? null,
        language: row.metaData?.language ?? null,
      }));
    }),
  generateInsights: publicProcedure
    .input(
      z.object({
        conversationId: z.string().min(1),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await assertConversationToken(ctx.headers, input.conversationId);

      return await handleWebsocketConversationStoppedInsights(
        input.conversationId,
        ctx,
      );
    }),
});

function forbiddenOrganization() {
  return new TRPCError({
    code: "FORBIDDEN",
    message: "Organization access denied",
  });
}
