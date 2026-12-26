import { and, desc, eq, inArray, sql } from "@convoform/db";
import {
  conversation,
  fileUpload,
  notOwnerPreview,
} from "@convoform/db/src/schema";

import { assertFormInOrg, formNotFoundError } from "../../lib/formAccess";
import {
  type FormAnalytics,
  buildFormAnalytics,
} from "../../lib/formAnalytics";
import type { ActionContext } from "../../types/actionContextType";
import { getLatestFormVersion } from "../form/formVersionHelpers";
import { getOneFormWithFields } from "../form/getOneFormWithFields";

/** Everything the analytics page of one form shows, from one read. */
export async function getFormAnalytics(
  formId: string,
  ctx: ActionContext & { orgId: string },
): Promise<FormAnalytics> {
  await assertFormInOrg(ctx, formId);

  const [fields, conversations] = await Promise.all([
    getPublishedFields(formId, ctx),
    ctx.db
      .select({
        id: conversation.id,
        name: conversation.name,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        finishedAt: conversation.finishedAt,
        isInProgress: conversation.isInProgress,
        channelType: conversation.channelType,
        currentFieldId: conversation.currentFieldId,
        formFieldResponses: conversation.formFieldResponses,
        // Only the flags: transcripts are large and hold the whole chat.
        replyNeededFollowUp: sql<
          boolean[] | null
        >`(select jsonb_agg(coalesce(message->>'needsFollowUp', 'false') = 'true' order by position) from unnest(${conversation.transcript}) with ordinality as t(message, position) where message->>'role' = 'user')`,
      })
      .from(conversation)
      .where(
        and(
          eq(conversation.formId, formId),
          eq(conversation.organizationId, ctx.orgId),
          notOwnerPreview(conversation),
        ),
      )
      .orderBy(desc(conversation.createdAt), desc(conversation.id)),
  ]);

  const fileIds = conversations.flatMap(({ formFieldResponses }) =>
    formFieldResponses.flatMap(({ fieldConfiguration, fieldValue }) =>
      fieldConfiguration?.inputType === "fileUpload" && fieldValue
        ? [fieldValue]
        : [],
    ),
  );
  const files =
    fileIds.length > 0
      ? await ctx.db
          .select({
            id: fileUpload.id,
            mimeType: fileUpload.mimeType,
            expiresAt: fileUpload.expiresAt,
            isDeleted: fileUpload.isDeleted,
          })
          .from(fileUpload)
          .where(
            and(
              eq(fileUpload.organizationId, ctx.orgId),
              inArray(fileUpload.id, fileIds),
            ),
          )
      : [];

  return buildFormAnalytics({ fields, conversations, files });
}

/** What respondents are asked today; the draft only before the first publish. */
async function getPublishedFields(formId: string, ctx: ActionContext) {
  const version = await getLatestFormVersion(formId, ctx);
  if (version) return version.snapshot.formFields;

  const draft = await getOneFormWithFields(formId, ctx);
  if (!draft) throw formNotFoundError();
  return draft.formFields;
}
