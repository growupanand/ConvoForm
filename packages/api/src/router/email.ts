import { eq } from "@convoform/db";
import { conversation, form } from "@convoform/db/src/schema";
import { sendFormResponseEmail } from "@convoform/email";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { sendContinueOnDesktopLink } from "../actions/email/sendContinueOnDesktopLink";
import { getFormNotificationEmail } from "../actions/form/getFormNotificationEmail";
import { formatFieldValueForExport } from "../lib/videoAnswer";
import { authProtectedProcedure } from "../procedures/authProtectedProcedure";
import { internalProcedure } from "../procedures/internalProcedure";
import { createTRPCRouter } from "../trpc";
import { getBaseUrl } from "../utils/url";

export const emailRouter = createTRPCRouter({
  sendFormResponse: internalProcedure
    .input(
      z.object({
        responseId: z.string().min(1),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const [result] = await ctx.db
        .select({
          id: conversation.id,
          formId: conversation.formId,
          transcript: conversation.transcript,
          formFieldResponses: conversation.formFieldResponses,
          metaData: conversation.metaData,
          finishedAt: conversation.finishedAt,
          formName: form.name,
          formOwnerId: form.userId,
          organizationId: form.organizationId,
        })
        .from(conversation)
        .innerJoin(form, eq(conversation.formId, form.id))
        .where(eq(conversation.id, input.responseId))
        .limit(1);

      if (!result) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      if (!result.finishedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Conversation is not finished",
        });
      }

      // Editor previews are not real responses and must not notify the owner.
      if (result.metaData?.isOwnerPreview === true) {
        return;
      }

      const recipient = await getFormNotificationEmail(
        { organizationId: result.organizationId, userId: result.formOwnerId },
        ctx,
      );
      if (!recipient) {
        console.warn(`No recipient for the response email of ${result.formId}`);
        return;
      }

      await sendFormResponseEmail({
        to: recipient,
        formName: result.formName,
        responseId: result.id,
        currentFieldResponses: result.formFieldResponses.map((field) => ({
          fieldName: field.fieldName,
          fieldValue: formatFieldValueForExport(
            field.fieldValue,
            field.fieldConfiguration?.inputType,
          ),
          inputType: field.fieldConfiguration?.inputType,
        })),
        transcript: result.transcript.map((message) => ({
          role: message.role,
          content: message.content,
        })),
        metadata: result.metaData,
        responseLink: `${getBaseUrl()}/forms/${result.formId}/conversations/${result.id}`,
      });
    }),

  sendContinueOnDesktop: authProtectedProcedure.mutation(async ({ ctx }) => {
    return sendContinueOnDesktopLink({
      userId: ctx.userId,
      orgId: ctx.auth.orgId,
      user: ctx.user,
      analytics: ctx.analytics,
    });
  }),
});
