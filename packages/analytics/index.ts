import { PosthogAnalyticsProvider } from "./src/providers/posthogAnalyticsProvider";

export const analytics = new PosthogAnalyticsProvider();

// Export types for external usage
export type { LanguageModel } from "ai";
export type {
  LLMAnalyticsMetadata,
  LLMActionType,
} from "./src/schema";
export type {
  ConversationEventName,
  ConversationEventProperties,
  TrackConversationEvent,
} from "./src/conversationEvents";
export { isUserEmployee } from "./src/utils";
export {
  llmActionType,
  llmAnalyticsMetadata,
} from "./src/schema";
