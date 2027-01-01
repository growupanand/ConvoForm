import { and, desc, eq, inArray, sql } from "@convoform/db";
import {
  type ConversationLabel,
  conversation,
  fileUpload,
  formVersion,
  notOwnerPreview,
} from "@convoform/db/src/schema";

import { assertFormInOrg, formNotFoundError } from "../../lib/formAccess";
import {
  type AnalyticsPeriod,
  type FormAnalytics,
  type QuestionAnswer,
  type StoredResponse,
  buildFormAnalytics,
  buildQuestionAnswers,
} from "../../lib/formAnalytics";
import type { ActionContext } from "../../types/actionContextType";
import { getLatestFormVersion } from "../form/formVersionHelpers";
import { getOneFormWithFields } from "../form/getOneFormWithFields";

type OrgActionContext = ActionContext & { orgId: string };

/** Everything the analytics page of one form shows, from one read. */
export async function getFormAnalytics(
  { formId, ...period }: AnalyticsPeriod & { formId: string },
  ctx: OrgActionContext,
): Promise<FormAnalytics> {
  const { fields, conversations } = await loadResponses(formId, ctx);
  const versions = await ctx.db
    .select({
      versionNumber: formVersion.versionNumber,
      publishedAt: formVersion.publishedAt,
    })
    .from(formVersion)
    .where(eq(formVersion.formId, formId))
    .orderBy(formVersion.versionNumber);

  const fileIds = conversations.flatMap(({ formFieldResponses }) =>
    formFieldResponses.flatMap(({ fieldConfiguration, fieldValue }) =>
      fieldConfiguration?.inputType === "fileUpload" &&
      typeof fieldValue === "string" &&
      fieldValue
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

  return buildFormAnalytics({
    fields,
    conversations,
    files,
    versions,
    period,
  });
}

/**
 * Every answer to one question, for reading and searching all of them. Reads
 * only that question's answers and no transcripts, so opening several lists of
 * a large form stays cheap without caching anyone's answers in memory.
 */
export async function getQuestionAnswers(
  {
    formId,
    questionId,
    ...period
  }: AnalyticsPeriod & { formId: string; questionId: string },
  ctx: OrgActionContext,
): Promise<QuestionAnswer[]> {
  const responses = await loadResponses(formId, ctx, { questionId });
  return buildQuestionAnswers({ ...responses, period }, questionId);
}

async function loadResponses(
  formId: string,
  ctx: OrgActionContext,
  { questionId }: { questionId?: string } = {},
) {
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
        formFieldResponses: questionId
          ? selectResponsesTo(questionId)
          : conversation.formFieldResponses,
        replyNeededFollowUp: questionId
          ? sql<null>`null`
          : selectFollowUpFlags(),
        // Only this label: the metadata also holds the IP address.
        leadTemperature: sql<ConversationLabel | null>`${conversation.metaData}->'labels'->'temperature'`,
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

  return { fields, conversations };
}

/**
 * The answers to one question. Other questions keep only their id and name, so
 * answers are assigned to questions the same way as in a full read. Entries
 * without an id are kept whole, because they are matched by name.
 */
function selectResponsesTo(questionId: string) {
  return sql<
    StoredResponse[]
  >`(select coalesce(jsonb_agg(case when coalesce(response->>'id', '') in ('', ${questionId}) then response else jsonb_build_object('id', response->'id', 'fieldName', response->'fieldName') end order by position), '[]'::jsonb) from unnest(${conversation.formFieldResponses}) with ordinality as t(response, position))`;
}

/** Only the flags: transcripts are large and hold the whole chat. */
function selectFollowUpFlags() {
  return sql<
    boolean[] | null
  >`(select jsonb_agg(coalesce(message->>'needsFollowUp', 'false') = 'true' order by position) from unnest(${conversation.transcript}) with ordinality as t(message, position) where message->>'role' = 'user')`;
}

/** What respondents are asked today; the draft only before the first publish. */
async function getPublishedFields(formId: string, ctx: ActionContext) {
  const version = await getLatestFormVersion(formId, ctx);
  if (version) return version.snapshot.formFields;

  const draft = await getOneFormWithFields(formId, ctx);
  if (!draft) throw formNotFoundError();
  return draft.formFields;
}
