import type { EventName } from "./schema";

/**
 * Events emitted while a respondent fills a form. Properties must never hold
 * respondent data: no answers, transcript text, hidden field values or raw
 * error messages (provider errors can echo the prompt).
 */
export type ConversationEventName = Extract<
  EventName,
  | "formField:reach"
  | "formField:answer"
  | "formField:retry"
  | "formField:loopGuard"
  | "ai:failed"
  | "conversation:failed"
  | "conversation:abandon"
  | "fileUpload:failed"
>;

export type ConversationEventProperties = Record<
  string,
  string | number | boolean | null | undefined
>;

export type TrackConversationEvent = (
  eventName: ConversationEventName,
  properties: ConversationEventProperties,
) => void;
