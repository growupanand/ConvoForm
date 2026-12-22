"use client";

import type { UseConvoFormReturnType } from "@/hooks/useConvoForm";
import { useChat } from "@ai-sdk/react";
import type { CoreServiceUIMessage } from "@convoform/ai";
import type { CoreConversation } from "@convoform/db/src/schema";
import type { ILogger } from "@convoform/logger";
import { type EdgeTracer, createBrowserTracer } from "@convoform/tracing/edge";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DesignPreviewDraft, ViewerForm } from "./designDraftOverlay";

export type UsePreviewConvoFormProps = {
  /** Effective editor draft; the server overlays `draft` on the saved form. */
  form: ViewerForm;
  draft: DesignPreviewDraft;
  language?: string;
  logger?: ILogger;
  tracer?: EdgeTracer;
};

/**
 * Stateless AI test for the form editor. It mirrors `useConvoForm`'s stream
 * handling, but holds the conversation snapshot in the browser and sends only
 * runtime state plus the unsaved draft on every turn. Nothing is persisted and
 * no websocket events or finish requests are emitted.
 */
export function usePreviewConvoForm(
  props: UsePreviewConvoFormProps,
): UseConvoFormReturnType {
  const [conversation, setConversation] = useState<CoreConversation | null>(
    null,
  );
  const conversationRef = useRef<CoreConversation | null>(null);
  const draftRef = useRef(props.draft);
  const languageRef = useRef(props.language);
  const formIdRef = useRef(props.form.id);
  const loggerRef = useRef(props.logger);

  draftRef.current = props.draft;
  languageRef.current = props.language;
  formIdRef.current = props.form.id;
  loggerRef.current = props.logger;

  const tracerRef = useRef<EdgeTracer | null>(null);

  useEffect(() => {
    if (!tracerRef.current) {
      tracerRef.current =
        props.tracer ?? createBrowserTracer("convoform-preview-client");
    }
  }, [props.tracer]);

  const streamSpanRef = useRef<ReturnType<EdgeTracer["startSpan"]> | null>(
    null,
  );
  const loadingSpanRef = useRef<ReturnType<EdgeTracer["startSpan"]> | null>(
    null,
  );

  const requestSnapshotRef = useRef<{
    conversation: CoreConversation | null;
    messages: CoreServiceUIMessage[];
  } | null>(null);
  const pendingFinalConversationRef = useRef<CoreConversation | null>(null);
  const isSwitchLanguageRequestRef = useRef(false);
  const switchLanguageFailedRef = useRef(false);
  const requestStartTimeRef = useRef<number | null>(null);
  const firstByteReceivedRef = useRef<boolean>(false);
  const messagesRef = useRef<CoreServiceUIMessage[]>([]);

  const updateConversation = useCallback(
    (nextConversation: CoreConversation | null) => {
      conversationRef.current = nextConversation;
      setConversation(nextConversation);
    },
    [],
  );

  const { setMessages, sendMessage, messages, status, error, clearError } =
    useChat<CoreServiceUIMessage>({
      transport: new DefaultChatTransport({
        api: "/api/preview/conversation",
        // Keep the request body to our preview payload instead of the AI SDK's
        // chat transport envelope (id, messages, trigger).
        prepareSendMessagesRequest: ({ body }) => ({ body: body ?? {} }),
      }),
      onData: async (dataPart) => {
        if (dataPart.type === "data-conversation") {
          const updatedConversation = dataPart.data as CoreConversation;

          if (updatedConversation.finishedAt) {
            // Keep the end screen hidden until the stream closes cleanly.
            pendingFinalConversationRef.current = updatedConversation;
            updateConversation({
              ...updatedConversation,
              finishedAt: null,
            });
          } else {
            updateConversation(updatedConversation);
          }

          if (tracerRef.current) {
            tracerRef.current.setTraceId(updatedConversation.id);
          }

          if (streamSpanRef.current) {
            streamSpanRef.current.addEvent("conversation_updated");
          }
        }
      },
      onFinish: () => {
        const pendingFinalConversation = pendingFinalConversationRef.current;
        if (pendingFinalConversation) {
          pendingFinalConversationRef.current = null;
          updateConversation(pendingFinalConversation);
        }

        requestSnapshotRef.current = null;

        if (streamSpanRef.current) {
          streamSpanRef.current.end();
          streamSpanRef.current = null;
        }

        if (tracerRef.current) {
          tracerRef.current.flush();
        }
      },
      onError: (chatError) => {
        const requestSnapshot = requestSnapshotRef.current;
        requestSnapshotRef.current = null;
        pendingFinalConversationRef.current = null;

        if (isSwitchLanguageRequestRef.current) {
          switchLanguageFailedRef.current = true;
        }

        if (requestSnapshot) {
          updateConversation(requestSnapshot.conversation);
          setMessages(requestSnapshot.messages);
        }

        if (loadingSpanRef.current) {
          loadingSpanRef.current.setStatus(
            "error",
            chatError instanceof Error ? chatError.message : String(chatError),
          );
          loadingSpanRef.current.end();
          loadingSpanRef.current = null;
        }
        if (streamSpanRef.current) {
          streamSpanRef.current.setStatus(
            "error",
            chatError instanceof Error ? chatError.message : String(chatError),
          );
          streamSpanRef.current.end();
          streamSpanRef.current = null;
        }
      },
    });

  messagesRef.current = messages;

  const isConversationInitialized = !!conversation;
  const currentFieldId = conversation?.currentFieldId ?? null;
  const currentFieldName = useMemo(() => {
    if (!isConversationInitialized) {
      return null;
    }
    return (
      conversation.formFieldResponses.find(
        (field) => field.id === currentFieldId,
      )?.fieldName ?? null
    );
  }, [
    isConversationInitialized,
    conversation?.currentFieldId,
    conversation?.formFieldResponses,
  ]);

  const progress = useMemo(() => {
    if (!isConversationInitialized) {
      return 0;
    }
    return (
      conversation.formFieldResponses.filter((field) => field.fieldValue)
        .length / conversation.formFieldResponses.length
    );
  }, [isConversationInitialized, conversation?.formFieldResponses]);

  const conversationState = useMemo(() => {
    if (!isConversationInitialized) {
      if (status === "submitted" || status === "streaming") {
        return "initializing";
      }
      return "idle";
    }
    if (conversation.finishedAt) {
      return "completed";
    }
    return "inProgress";
  }, [isConversationInitialized, conversation?.finishedAt, status]);

  const currentQuestionText = useMemo(() => {
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) {
      return null;
    }
    return lastMessage.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n");
  }, [messages]);

  useEffect(() => {
    if (
      status === "streaming" &&
      !streamSpanRef.current &&
      requestStartTimeRef.current !== null
    ) {
      const ttfb = Date.now() - requestStartTimeRef.current;
      firstByteReceivedRef.current = true;

      if (tracerRef.current) {
        if (loadingSpanRef.current) {
          loadingSpanRef.current.end();
          loadingSpanRef.current = null;
        }

        streamSpanRef.current = tracerRef.current.startSpan("stream_question", {
          ttfb_ms: ttfb,
          form_id: formIdRef.current,
          field_name: currentFieldName ?? undefined,
        });
      }

      loggerRef.current?.info("Preview client: Stream started (TTFB)", {
        ttfb,
        status,
        formId: formIdRef.current,
        conversationId: conversation?.id,
        organizationId: conversation?.organizationId,
        fieldName: currentFieldName,
      });

      requestStartTimeRef.current = null;
    }

    streamSpanRef.current?.setAttribute("field_name", currentFieldName ?? "");
  }, [
    status,
    conversation?.id,
    conversation?.organizationId,
    currentFieldName,
  ]);

  const buildPreviewState = useCallback(
    (snapshot: CoreConversation, formId: string, fallbackLanguage?: string) => {
      const language = snapshot.metaData?.language ?? fallbackLanguage;
      return {
        formId,
        transcript: snapshot.transcript ?? [],
        fieldValue: Object.fromEntries(
          (snapshot.formFieldResponses ?? []).map((field) => [
            field.id,
            field.fieldValue ?? null,
          ]),
        ),
        currentFieldId: snapshot.currentFieldId ?? null,
        finishedAt: snapshot.finishedAt ?? null,
        metaData: language ? { language } : {},
      };
    },
    [],
  );

  const submitAnswer = useCallback(
    async (answerText: string) => {
      requestStartTimeRef.current = Date.now();
      firstByteReceivedRef.current = false;

      if (tracerRef.current) {
        if (!tracerRef.current.getTraceId()) {
          tracerRef.current.startTrace();
        }

        loadingSpanRef.current = tracerRef.current.startSpan("submit_answer", {
          answer_text: answerText,
          is_initialization: !conversationRef.current,
          form_id: formIdRef.current,
          field_name: currentFieldName || undefined,
        });
      }

      requestSnapshotRef.current = {
        conversation: conversationRef.current,
        messages: [...messagesRef.current],
      };
      pendingFinalConversationRef.current = null;

      setMessages([]);

      const traceHeaders: Record<string, string> = {};
      const traceparent = tracerRef.current?.getTraceparent();
      if (traceparent) {
        traceHeaders.traceparent = traceparent;
      }

      const formId = formIdRef.current;
      const language = languageRef.current;
      const currentConversation = conversationRef.current;
      const body = currentConversation
        ? {
            type: "existing" as const,
            formId,
            answerText,
            ...(language ? { language } : {}),
            draft: draftRef.current,
            state: buildPreviewState(currentConversation, formId, language),
          }
        : {
            type: "new" as const,
            formId,
            ...(language ? { language } : {}),
            draft: draftRef.current,
          };

      return await sendMessage(undefined, {
        body,
        headers: traceHeaders,
      });
    },
    [buildPreviewState, currentFieldName, sendMessage],
  );

  const initializeConversation = useCallback(async () => {
    if (conversationRef.current) {
      throw new Error("Conversation already initialized");
    }
    await submitAnswer("answer text in body");
  }, [submitAnswer]);

  const switchLanguage = useCallback(
    async (language: string) => {
      const currentConversation = conversationRef.current;
      if (!currentConversation || currentConversation.finishedAt) {
        return;
      }

      requestStartTimeRef.current = Date.now();
      firstByteReceivedRef.current = false;
      requestSnapshotRef.current = {
        conversation: currentConversation,
        messages: [...messagesRef.current],
      };
      pendingFinalConversationRef.current = null;

      if (!tracerRef.current?.getTraceId()) {
        tracerRef.current?.startTrace();
      }

      const traceHeaders: Record<string, string> = {};
      const traceparent = tracerRef.current?.getTraceparent();
      if (traceparent) {
        traceHeaders.traceparent = traceparent;
      }

      isSwitchLanguageRequestRef.current = true;
      switchLanguageFailedRef.current = false;

      try {
        await sendMessage(undefined, {
          body: {
            type: "switchLanguage",
            formId: formIdRef.current,
            language,
            draft: draftRef.current,
            state: buildPreviewState(
              currentConversation,
              formIdRef.current,
              languageRef.current,
            ),
          },
          headers: traceHeaders,
        });
      } finally {
        isSwitchLanguageRequestRef.current = false;
      }

      if (switchLanguageFailedRef.current) {
        throw new Error("Failed to switch language");
      }
    },
    [buildPreviewState, sendMessage],
  );

  const resetConversation = useCallback(async () => {
    updateConversation(null);
    setMessages([]);
    clearError();
    requestSnapshotRef.current = null;
    pendingFinalConversationRef.current = null;
  }, [clearError, setMessages, updateConversation]);

  return {
    initializeConversation,
    resetConversation,
    submitAnswer,
    switchLanguage,
    conversation,
    messages,
    chatStatus: status,
    error,
    currentFieldId,
    currentQuestionText,
    conversationState,
    progress,
  };
}
