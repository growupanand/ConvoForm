import type { RespondentMetadata } from "@convoform/db/src/schema";

type ConversationAnalyticsSource = {
  id: string;
  formId: string;
  organizationId: string;
  formVersionId?: string | null;
  channelType?: string | null;
  createdAt?: Date | null;
  name?: string;
  isInProgress?: boolean;
  finishedAt?: Date | null;
  metaData?: RespondentMetadata | null;
  formFieldResponses?: Array<{ fieldValue: string | null }>;
  transcript?: unknown[];
};

export function getConversationRespondentDistinctId(conversationId: string) {
  return conversationId;
}

/** Whole seconds between two dates, or undefined when one is missing. */
export function getConversationDurationSeconds(
  startedAt: Date | null | undefined,
  endedAt: Date | null | undefined,
) {
  if (!startedAt || !endedAt) return undefined;
  return Math.max(
    0,
    Math.round((endedAt.getTime() - startedAt.getTime()) / 1000),
  );
}

/**
 * Properties shared by every conversation event. Only the names of the hidden
 * fields are included; their values can identify the respondent.
 */
export function buildConversationAnalyticsBaseProperties(
  conversation: Pick<
    ConversationAnalyticsSource,
    "formId" | "formVersionId" | "channelType" | "metaData"
  > & { id: string | null; organizationId?: string },
) {
  return {
    conversationId: conversation.id,
    formId: conversation.formId,
    formVersionId: conversation.formVersionId ?? null,
    organizationId: conversation.organizationId,
    channel: conversation.channelType ?? "web",
    hiddenFieldNames: Object.keys(
      conversation.metaData?.trackingParams ?? {},
    ).sort(),
    isOwnerPreview: conversation.metaData?.isOwnerPreview === true,
    isUserEmployee: conversation.metaData?.isUserEmployee === true,
  };
}

export function buildConversationAnalyticsTrackPayload(
  conversation: ConversationAnalyticsSource,
) {
  const formFieldResponses = conversation.formFieldResponses ?? [];
  const answeredFieldsCount = formFieldResponses.filter(
    (field) => field.fieldValue != null && field.fieldValue !== "",
  ).length;

  return {
    distinctId: getConversationRespondentDistinctId(conversation.id),
    groups: {
      organization: conversation.organizationId,
    } as const,
    properties: {
      ...buildConversationAnalyticsBaseProperties(conversation),
      isInProgress: conversation.isInProgress,
      finishedAt: conversation.finishedAt,
      answeredFieldsCount,
      totalFields: formFieldResponses.length,
      transcriptMessageCount: conversation.transcript?.length ?? 0,
      durationSeconds: getConversationDurationSeconds(
        conversation.createdAt,
        conversation.finishedAt,
      ),
    },
  };
}
