"use client";

import { api } from "@/trpc/react";
import { useChat } from "@ai-sdk/react";
import type { CoreServiceUIMessage } from "@convoform/ai";
import type { CoreConversation } from "@convoform/db/src/schema";
import { createBrowserTracer } from "@convoform/tracing/edge";
import { sendMessage as sendWebsocketMessage } from "@convoform/websocket-client";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_DOMAIN } from "./constants";
import type {
  EdgeSpanHandle,
  EdgeTracer,
  UseConvoFormProps,
  UseConvoFormReturnType,
} from "./types";

// ============================================================
// useConvoForm Hook
// ============================================================

export function useConvoForm(props: UseConvoFormProps): UseConvoFormReturnType {
  const [conversation, setConversation] = useState<CoreConversation | null>(
    null,
  );

  // Proves to the realtime server which conversation this browser answers.
  const { realtime } = api.useUtils();
  const realtimeTokenRef = useRef<string | null>(null);

  const reportStopped = useCallback(() => {
    if (!realtimeTokenRef.current) return;
    sendWebsocketMessage("conversation:stopped", {
      token: realtimeTokenRef.current,
    });
    realtimeTokenRef.current = null;
  }, []);

  // Initialize tracer
  // We use a ref to keep the tracer instance stable
  const tracerRef = useRef<EdgeTracer | null>(null);

  useEffect(() => {
    if (!tracerRef.current) {
      // Use provided tracer or fall back to browser tracer (for local development)
      tracerRef.current =
        props.tracer ?? createBrowserTracer("convoform-react-client");
    }
  }, [props.tracer]);

  // Track active spans
  const streamSpanRef = useRef<EdgeSpanHandle | null>(null);
  const loadingSpanRef = useRef<EdgeSpanHandle | null>(null);

  // Snapshot the state before each request so a stream error can roll back.
  const requestSnapshotRef = useRef<{
    conversation: CoreConversation | null;
    messages: CoreServiceUIMessage[];
  } | null>(null);
  // Hold the completed conversation until the stream closes cleanly.
  const pendingFinalConversationRef = useRef<CoreConversation | null>(null);
  // Language switches need to reject on a stream error so the viewer can
  // restore the previous language.
  const isSwitchLanguageRequestRef = useRef(false);
  const switchLanguageFailedRef = useRef(false);

  // TTFB tracking
  const requestStartTimeRef = useRef<number | null>(null);
  const firstByteReceivedRef = useRef<boolean>(false);

  const { setMessages, sendMessage, messages, status, error, clearError } =
    useChat<CoreServiceUIMessage>({
      transport: new DefaultChatTransport({
        api: `${props.apiDomain ?? API_DOMAIN}/api/conversation`,
      }),
      onData: async (dataPart) => {
        if (dataPart.type === "data-conversation") {
          const updatedConversation = dataPart.data as CoreConversation;

          if (updatedConversation.finishedAt) {
            // The server persists the final snapshot in onFinish. Keep the end
            // screen hidden until the stream closes cleanly.
            pendingFinalConversationRef.current = updatedConversation;
            setConversation({
              ...updatedConversation,
              finishedAt: null,
            });
          } else {
            setConversation(updatedConversation);
          }

          // Update trace ID to match conversation ID for unifying traces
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
          setConversation(pendingFinalConversation);
        }

        requestSnapshotRef.current = null;

        // End stream span when generation finishes
        if (streamSpanRef.current) {
          streamSpanRef.current.end();
          streamSpanRef.current = null;
        }

        // Flush traces
        if (tracerRef.current) {
          tracerRef.current.flush();
        }
      },
      onError: (error) => {
        const requestSnapshot = requestSnapshotRef.current;
        requestSnapshotRef.current = null;
        pendingFinalConversationRef.current = null;

        if (isSwitchLanguageRequestRef.current) {
          switchLanguageFailedRef.current = true;
        }

        if (requestSnapshot) {
          setConversation(requestSnapshot.conversation);
          setMessages(requestSnapshot.messages);
        }

        props.onError?.(error);
        if (loadingSpanRef.current) {
          loadingSpanRef.current.setStatus(
            "error",
            error instanceof Error ? error.message : String(error),
          );
          loadingSpanRef.current.end();
          loadingSpanRef.current = null;
        }
        if (streamSpanRef.current) {
          streamSpanRef.current.setStatus(
            "error",
            error instanceof Error ? error.message : String(error),
          );
          streamSpanRef.current.end();
          streamSpanRef.current = null;
        }
      },
    });

  // Handle onFinish when conversation is completed
  useEffect(() => {
    if (conversation?.finishedAt && props.onFinish) {
      props.onFinish(conversation);
    }
  }, [conversation?.finishedAt, conversation?.id]);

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

  // Track TTFB / Streaming Start
  useEffect(() => {
    if (
      status === "streaming" &&
      !streamSpanRef.current &&
      requestStartTimeRef.current !== null
    ) {
      const ttfb = Date.now() - requestStartTimeRef.current;
      firstByteReceivedRef.current = true;

      // Start stream span
      if (tracerRef.current) {
        // End 'submit_answer' span (loading state) if it's still open
        if (loadingSpanRef.current) {
          loadingSpanRef.current.end();
          loadingSpanRef.current = null;
        }

        // Start stream span
        streamSpanRef.current = tracerRef.current.startSpan("stream_question", {
          ttfb_ms: ttfb,
          form_id: props.formId,
          field_name: currentFieldName ?? undefined,
        });
      }

      props.logger?.info("Client: Stream started (TTFB)", {
        ttfb,
        status,
        formId: props.formId,
        conversationId: conversation?.id,
        organizationId: conversation?.organizationId,
        fieldName: currentFieldName,
      });

      // Reset for next request
      requestStartTimeRef.current = null;
    }

    streamSpanRef.current?.setAttribute("field_name", currentFieldName ?? "");
  }, [
    status,
    props.logger,
    props.formId,
    conversation?.id,
    conversation?.organizationId,
    currentFieldName,
  ]);

  const transportBody = useMemo(() => {
    return {
      formId: props.formId,
      type: conversation ? "existing" : "new",
      ...(props.language ? { language: props.language } : {}),
      coreConversation: conversation
        ? {
            id: conversation.id,
            currentFieldId: conversation.currentFieldId,
          }
        : null,
      ...(!conversation && props.trackingParams
        ? { trackingParams: props.trackingParams }
        : {}),
      ...(!conversation && props.isDraftPreview ? { previewDraft: true } : {}),
    };
  }, [
    conversation,
    props.formId,
    props.language,
    props.trackingParams,
    props.isDraftPreview,
  ]);

  const submitAnswer = useCallback(
    async (answerText: string) => {
      // Track request start time for TTFB measurement
      requestStartTimeRef.current = Date.now();
      firstByteReceivedRef.current = false;

      // Start trace if not already started
      if (tracerRef.current) {
        // If we have a conversation ID, trace ID is already set.
        // If not, a new trace ID will be generated by startSpan if not set.
        // But we want to ensure we have a trace ID to send to server.
        if (!tracerRef.current.getTraceId()) {
          tracerRef.current.startTrace();
        }

        loadingSpanRef.current = tracerRef.current.startSpan("submit_answer", {
          answer_text: answerText,
          is_initialization: !isConversationInitialized,
          form_id: props.formId,
          field_name: currentFieldName || undefined,
        });
      }

      props.logger?.debug("Client: Request started", {
        answerLength: answerText.length,
        isInitialization: !isConversationInitialized,
        formId: props.formId,
        conversationId: conversation?.id,
        organizationId: conversation?.organizationId,
        fieldName: currentFieldName,
      });

      requestSnapshotRef.current = {
        conversation,
        messages: [...messages],
      };
      pendingFinalConversationRef.current = null;

      setMessages([]);

      // Get headers to propagate trace context
      const traceHeaders: Record<string, string> = {};
      if (tracerRef.current) {
        const traceparent = tracerRef.current.getTraceparent();
        if (traceparent) {
          traceHeaders.traceparent = traceparent;
        }
      }

      return await sendMessage(undefined, {
        body: {
          ...transportBody,
          answerText,
        },
        headers: traceHeaders,
      });
    },
    [
      transportBody,
      sendMessage,
      props.logger,
      isConversationInitialized,
      props.formId,
      conversation,
      messages,
      currentFieldName,
    ],
  );

  const initializeConversation = async () => {
    if (isConversationInitialized) {
      throw new Error("Conversation already initialized");
    }
    await submitAnswer("answer text in body");
  };

  /**
   * Ask the server to re-ask the pending question in another language.
   *
   * Before the conversation starts and after it finishes this is a local-only
   * no-op: the next `new` request carries the language, and a finished
   * conversation cannot be changed. The current messages are kept on screen so
   * the answer input never unmounts while the new question streams in; an
   * error restores the snapshot through `onError`.
   */
  const switchLanguage = useCallback(
    async (language: string) => {
      if (!conversation || conversation.finishedAt) {
        return;
      }

      requestStartTimeRef.current = Date.now();
      firstByteReceivedRef.current = false;
      requestSnapshotRef.current = {
        conversation,
        messages: [...messages],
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
            formId: props.formId,
            type: "switchLanguage",
            language,
            coreConversation: {
              id: conversation.id,
              currentFieldId: conversation.currentFieldId,
            },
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
    [conversation, messages, sendMessage, props.formId],
  );

  const clearConversationTokenCookie = useCallback(
    async (finishedConversationId: string) => {
      try {
        await fetch(
          `${props.apiDomain ?? API_DOMAIN}/api/conversation/finish`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              conversationId: finishedConversationId,
            }),
            credentials: "include",
          },
        );
      } catch {
        // Cookie cleanup is best effort and must not break the form flow.
      }
    },
    [props.apiDomain],
  );

  const resetConversation = useCallback(async () => {
    reportStopped();
    setConversation(null);
    setMessages([]);
    clearError();
    requestSnapshotRef.current = null;
    pendingFinalConversationRef.current = null;
    // Clear tracer state on reset? Maybe keep it for continuity unless strict reset needed
  }, [setMessages, clearError, reportStopped]);

  // =========================================================
  // ----------------- Websocket Events ----------------------
  // =========================================================

  useEffect(() => {
    if (!conversation?.id) return;

    let isActive = true;
    realtime.respondentToken
      .fetch({ conversationId: conversation.id })
      .then((token) => {
        if (!isActive) return;
        realtimeTokenRef.current = token;
        sendWebsocketMessage("conversation:started", { token });
      })
      // Live updates are an extra. The form works without them.
      .catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, [conversation?.id, realtime]);

  useEffect(() => {
    if (!conversation?.finishedAt) return;

    reportStopped();
    void clearConversationTokenCookie(conversation.id);
  }, [
    conversation?.finishedAt,
    conversation?.id,
    reportStopped,
    clearConversationTokenCookie,
  ]);

  return {
    // Methods
    initializeConversation,
    resetConversation,
    submitAnswer,
    switchLanguage,
    // States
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
