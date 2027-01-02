import { DEMO_FORM_ID, createRealtimeToken } from "@convoform/common";
import { and, eq } from "@convoform/db";
import { conversation } from "@convoform/db/src/schema";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { env } from "../env";
import { assertConversationToken } from "../lib/conversationToken";
import { assertFormInOrg } from "../lib/formAccess";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { publicProcedure } from "../procedures/publicProcedure";
import { createTRPCRouter } from "../trpc";

/** Short-lived tokens that let a browser use the realtime server. */
export const realtimeRouter = createTRPCRouter({
  formToken: orgProtectedProcedure
    .input(z.object({ formId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      await assertFormInOrg(ctx, input.formId);
      return createRealtimeToken(
        { role: "formViewer", formId: input.formId },
        env.INTERNAL_EMAIL_API_SECRET,
      );
    }),

  conversationToken: orgProtectedProcedure
    .input(z.object({ conversationId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const owned = await ctx.db.query.conversation.findFirst({
        where: and(
          eq(conversation.id, input.conversationId),
          eq(conversation.organizationId, ctx.orgId),
        ),
        columns: { id: true },
      });
      if (!owned) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      return createRealtimeToken(
        { role: "conversationViewer", conversationId: owned.id },
        env.INTERNAL_EMAIL_API_SECRET,
      );
    }),

  /** The landing page shows live activity of the demo form to everyone. */
  demoToken: publicProcedure.query(() =>
    createRealtimeToken(
      { role: "formViewer", formId: DEMO_FORM_ID },
      env.INTERNAL_EMAIL_API_SECRET,
    ),
  ),

  /** For the respondent of a conversation, proven by their cookie. */
  respondentToken: publicProcedure
    .input(z.object({ conversationId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const { conversationId, formId } = await assertConversationToken(
        ctx.headers,
        input.conversationId,
      );
      return createRealtimeToken(
        { role: "respondent", formId, conversationId },
        env.INTERNAL_EMAIL_API_SECRET,
      );
    }),
});
