import type { ConversationServiceUIMessage } from "@convoform/ai";
import type { CoreConversation } from "@convoform/db/src/schema";
import type { ILogger } from "@convoform/logger";
import type { ChatStatus } from "ai";

/**
 *
 * Note: For some reason without this export i am getting type error in useConvoForm,
 * where it is not able to resolve Conversation type
 */
export type { Schema } from "@convoform/db";

export type ConversationSpanAttributes = {
  "conversation.id"?: string;
  "conversation.form_id"?: string;
  "conversation.organization_id"?: string;
  "conversation.type"?: "new" | "existing";
  "field.id"?: string;
  "field.type"?: string;
  "ai.model"?: string;
  "ai.token_count"?: number;
  "ai.duration_ms"?: number;
  [key: string]: string | number | boolean | undefined;
};

export interface EdgeSpanHandle {
  setAttribute(key: string, value: string | number | boolean): this;
  setAttributes(attributes: Record<string, string | number | boolean>): this;
  setStatus(status: "ok" | "error", message?: string): this;
  addEvent(
    name: string,
    attributes?: Record<string, string | number | boolean>,
  ): this;
  end(): void;
  getSpanId(): string;
  getTraceId(): string;
}

export interface EdgeTracer {
  setTraceId(traceId: string): void;
  getTraceId(): string | null;
  startTrace(headers?: Record<string, string | undefined>): {
    traceId: string;
    spanId: string;
  };
  startSpan(
    name: string,
    attributes?: ConversationSpanAttributes,
  ): EdgeSpanHandle;
  withSpan<T>(
    name: string,
    fn: (span: EdgeSpanHandle) => Promise<T>,
    attributes?: ConversationSpanAttributes,
  ): Promise<T>;
  getCurrentTraceId(): string | null;
  getTraceparent(): string | null;
  flush(): Promise<void>;
}

export type ConversationState =
  | "idle" // Initial state, no conversation started
  | "initializing" // Creating new conversation
  | "inProgress" // Conversation in progress
  | "completed"; // All fields collected, conversation finished

export type State = {
  /** Current field id */
  currentFieldId: string | null;
  /** Current question text */
  currentQuestionText: string | null;
  /** Conversation object from db */
  conversation: CoreConversation | null;
  /** Whole conversation state */
  conversationState: ConversationState;
  /** Whole conversation submission progress */
  progress: number;
  /** Streaming status of the chat */
  chatStatus: ChatStatus;
  /** Messages */
  messages: ConversationServiceUIMessage[];
  /** Error */
  error: Error | undefined;
};

export type Methods = {
  /** Create a new conversation in db and start conversation */
  initializeConversation: () => Promise<void>;
  /**
   * Submit an answer to the current question
   *
   * @param answer The answer text to the current question
   * @returns Promise<void> this promise will resolve when the answer is submitted and
   * the next question streaming text is ready
   */
  submitAnswer: (answerText: string) => Promise<void>;
  /**
   * Reset the conversation
   *
   * @returns Promise<void> this promise will resolve when the conversation is reset
   */
  resetConversation: () => Promise<void>;
  /**
   * Re-ask the current question in another language without advancing the
   * field. Local-only before the conversation starts or after it finishes.
   */
  switchLanguage: (language: string) => Promise<void>;
};

export type EventHandlers = {
  onUpdateConversation?: (conversation: CoreConversation) => Promise<void>;
  onError?: (error: Error) => void;
  onFinish?: (conversation: CoreConversation) => void;
};

export type UseConvoFormProps = EventHandlers & {
  formId: string;
  /** Ask the server for the editor draft instead of the published version. */
  isDraftPreview?: boolean;
  /** The respondent language, sent with new/existing conversation requests. */
  language?: string;
  apiDomain?: string;
  /**
   * URL parameters declared as hidden fields on the form, captured when the
   * respondent started the form. Only used for the first request.
   */
  trackingParams?: Record<string, string>;
  /** Optional logger instance for client-side logging */
  logger?: ILogger;
  /** Optional tracer instance for distributed tracing */
  tracer?: EdgeTracer;
};

export type UseConvoFormReturnType = State & Methods;
