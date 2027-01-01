import {
  ACTIVE_CONVERSATION_WINDOW_MS,
  STALE_IN_PROGRESS_MS,
} from "../constants/conversation";

type ConversationStatusInput = {
  finishedAt: Date | string | null;
  isInProgress: boolean;
  updatedAt: Date | string;
  channelType: string | null;
};

/**
 * Web conversations have a websocket lifecycle, so isInProgress is
 * authoritative: closing the tab flips them to abandoned immediately. Channel
 * conversations (WhatsApp, Telegram, ...) have no websocket lifecycle, so a
 * recently updated row stays active while the next inbound message is handled.
 *
 * A flag that nothing touched for a day is ignored, because the event that
 * clears it can get lost.
 */
export function isConversationInProgress(
  conversation: ConversationStatusInput,
  now: number = Date.now(),
) {
  if (conversation.finishedAt) {
    return false;
  }

  const updatedAt = new Date(conversation.updatedAt).getTime();
  const isUpdatedWithin = (ms: number) =>
    Number.isFinite(updatedAt) && now - updatedAt < ms;

  if (conversation.isInProgress) {
    return isUpdatedWithin(STALE_IN_PROGRESS_MS);
  }

  const hasWebsocketLifecycle =
    !conversation.channelType || conversation.channelType === "web";

  if (hasWebsocketLifecycle) {
    return false;
  }

  return isUpdatedWithin(ACTIVE_CONVERSATION_WINDOW_MS);
}
