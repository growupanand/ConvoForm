import type {
  ConversationEventName,
  ConversationEventProperties,
  TrackConversationEvent,
  analytics,
} from "@convoform/analytics";
import type { Conversation } from "@convoform/db/src/schema";
import {
  buildConversationAnalyticsBaseProperties,
  getConversationDurationSeconds,
  getConversationRespondentDistinctId,
} from "./conversationAnalytics";

type AnalyticsClient = Pick<typeof analytics, "track">;

/** The only fields a tracker reads. All but the ids may be unknown on errors. */
export type TrackedConversation = Pick<Conversation, "formId"> & {
  /** Null when the conversation could not be created. */
  id: string | null;
} & Partial<
    Pick<
      Conversation,
      "organizationId" | "formVersionId" | "channelType" | "metaData"
    >
  >;

export type ConversationEventTracker = {
  /** Starts sending right away and never throws or blocks the respondent. */
  track: TrackConversationEvent;
  /** Waits for events still being sent, up to `timeoutMs`. */
  settle: (timeoutMs?: number) => Promise<void>;
};

const DEFAULT_SETTLE_TIMEOUT_MS = 3_000;

/**
 * Sends conversation events to PostHog with the properties every per-form
 * report needs. The respondent is identified by the conversation id only.
 */
export function createConversationEventTracker(
  conversation: TrackedConversation,
  analyticsClient: AnalyticsClient,
): ConversationEventTracker {
  const pending = new Set<Promise<void>>();
  // A failed start has no conversation id. Use a random id without a person.
  const identity = conversation.id
    ? { distinctId: getConversationRespondentDistinctId(conversation.id) }
    : { distinctId: crypto.randomUUID(), isPersonless: true };

  const send = async (
    eventName: ConversationEventName,
    properties: ConversationEventProperties,
  ) => {
    try {
      await analyticsClient.track(eventName, {
        distinctId: identity.distinctId,
        ...(conversation.organizationId
          ? { groups: { organization: conversation.organizationId } }
          : {}),
        properties: {
          ...properties,
          ...buildConversationAnalyticsBaseProperties(conversation),
          ...("isPersonless" in identity
            ? { $process_person_profile: false }
            : {}),
        },
      });
    } catch (error) {
      console.warn(`Analytics: failed to send "${eventName}"`, error);
    }
  };

  return {
    track: (eventName, properties) => {
      const request = send(eventName, properties).finally(() => {
        pending.delete(request);
      });
      pending.add(request);
    },
    settle: async (timeoutMs = DEFAULT_SETTLE_TIMEOUT_MS) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        Promise.all(pending),
        new Promise((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
        }),
      ]);
      clearTimeout(timer);
    },
  };
}

/**
 * Reports a conversation whose respondent disconnected before finishing. The
 * respondent can still come back, so reports must exclude conversations that
 * also have a `conversation:complete` event.
 */
export async function trackConversationAbandoned(
  conversation: Pick<
    Conversation,
    | "id"
    | "formId"
    | "organizationId"
    | "formVersionId"
    | "channelType"
    | "metaData"
    | "finishedAt"
    | "createdAt"
    | "currentFieldId"
    | "formFieldResponses"
  >,
  analyticsClient: AnalyticsClient,
) {
  if (conversation.finishedAt) return;

  const fields = conversation.formFieldResponses;
  const lastFieldIndex = fields.findIndex(
    (field) => field.id === conversation.currentFieldId,
  );
  const tracker = createConversationEventTracker(conversation, analyticsClient);

  tracker.track("conversation:abandon", {
    lastFieldId: conversation.currentFieldId,
    lastFieldType: fields[lastFieldIndex]?.fieldConfiguration.inputType,
    lastFieldIndex,
    answeredFieldsCount: fields.filter((field) => field.fieldValue).length,
    totalFields: fields.length,
    durationSeconds: getConversationDurationSeconds(
      conversation.createdAt,
      new Date(),
    ),
  });
  await tracker.settle();
}
