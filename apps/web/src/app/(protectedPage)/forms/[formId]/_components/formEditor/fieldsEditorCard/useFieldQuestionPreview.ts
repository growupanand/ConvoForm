"use client";

import type { DesignPreviewDraft } from "@/components/formViewer/designDraftOverlay";
import { useFormContext } from "@/components/formViewer/formContext";
import { DEFAULT_FORM_TONE, type FormField } from "@convoform/db/src/schema";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import {
  buildFieldQuestionPreviewKey,
  getCachedFieldQuestion,
  setCachedFieldQuestion,
} from "./fieldQuestionPreviewCache";
import {
  type FieldQuestionPreviewRequestReason,
  shouldRequestFieldQuestionPreview,
} from "./fieldQuestionPreviewTrigger";
import type { FormHookData } from "./useFieldSheet";

export type FieldQuestionPreviewStatus =
  | "idle"
  | "loading"
  | "ready"
  | "error"
  | "empty";

export type FieldQuestionPreviewState = {
  status: FieldQuestionPreviewStatus;
  question: string | null;
  error: string | null;
  key: string | null;
};

type UseFieldQuestionPreviewParams = {
  formFieldId: string;
  formHook: UseFormReturn<FormHookData>;
};

const INITIAL_STATE: FieldQuestionPreviewState = {
  status: "idle",
  question: null,
  error: null,
  key: null,
};

export function useFieldQuestionPreview({
  formFieldId,
  formHook,
}: UseFieldQuestionPreviewParams) {
  const { form, language, previewDraft } = useFormContext();
  const fieldName = formHook.watch("fieldName") ?? "";
  const fieldDescription = formHook.watch("fieldDescription") ?? "";
  const fieldConfiguration = formHook.watch("fieldConfiguration");

  const formFields = form.formFields ?? [];
  const position = formFields.findIndex((field) => field.id === formFieldId);
  const overview = form.overview ?? "";
  const tone = form.tone ?? DEFAULT_FORM_TONE;
  const translations = form.translations ?? {};
  const canPreview =
    fieldName.trim().length > 0 && fieldDescription.trim().length > 0;

  const contentKey = useMemo(
    () =>
      buildFieldQuestionPreviewKey({
        fieldId: formFieldId,
        language,
        overview,
        tone,
        fieldName,
        fieldDescription,
        fieldConfiguration,
        translations,
        position,
      }),
    [
      fieldConfiguration,
      fieldDescription,
      fieldName,
      formFieldId,
      language,
      overview,
      position,
      tone,
      translations,
    ],
  );

  // The open sheet's live values override any published draft so the preview
  // always uses what is currently typed in the form fields.
  const draft = useMemo<DesignPreviewDraft>(
    () => ({
      ...previewDraft,
      fieldDrafts: {
        ...previewDraft.fieldDrafts,
        [formFieldId]: {
          fieldName,
          fieldDescription,
          fieldConfiguration:
            fieldConfiguration as FormField["fieldConfiguration"],
        },
      },
    }),
    [
      fieldConfiguration,
      fieldDescription,
      fieldName,
      formFieldId,
      previewDraft,
    ],
  );

  const [isOpen, setIsOpen] = useState(false);
  const [requestNonce, setRequestNonce] = useState(0);
  const [state, setState] = useState<FieldQuestionPreviewState>(INITIAL_STATE);
  const forceNextRef = useRef(false);
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const lastSuccessKeyRef = useRef<string | null>(null);
  const inFlightKeyRef = useRef<string | null>(null);

  const contentKeyRef = useRef(contentKey);
  const formIdRef = useRef(form.id);
  const languageRef = useRef(language);
  const draftRef = useRef(draft);
  const canPreviewRef = useRef(canPreview);

  contentKeyRef.current = contentKey;
  formIdRef.current = form.id;
  languageRef.current = language;
  draftRef.current = draft;
  canPreviewRef.current = canPreview;

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightKeyRef.current = null;
    lastSuccessKeyRef.current = null;
    requestSeqRef.current += 1;
    setIsOpen(false);
    setState(INITIAL_STATE);
  }, [formFieldId]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const key = contentKeyRef.current;
    const force = forceNextRef.current;
    forceNextRef.current = false;

    if (!canPreviewRef.current) {
      setState({ status: "empty", question: null, error: null, key });
      return;
    }

    const cachedQuestion = getCachedFieldQuestion(key);
    if (!force && cachedQuestion !== undefined) {
      lastSuccessKeyRef.current = key;
      setState({ status: "ready", question: cachedQuestion, error: null, key });
      return;
    }

    const seq = ++requestSeqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    inFlightKeyRef.current = key;

    setState((previous) => ({
      status: "loading",
      // Keep the last question on screen while a new one is generated.
      question: cachedQuestion ?? previous.question,
      error: null,
      key,
    }));

    void (async () => {
      try {
        const response = await fetch("/api/preview/conversation", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            type: "question",
            formId: formIdRef.current,
            fieldId: formFieldId,
            language: languageRef.current,
            draft: draftRef.current,
          }),
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => null)) as {
          question?: unknown;
          nonFieldError?: unknown;
          error?: unknown;
        } | null;

        if (!response.ok) {
          const message =
            (typeof payload?.nonFieldError === "string" &&
              payload.nonFieldError) ||
            (typeof payload?.error === "string" && payload.error) ||
            "Could not generate a preview question.";
          throw new Error(message);
        }

        const question =
          typeof payload?.question === "string" ? payload.question.trim() : "";
        if (!question) {
          throw new Error("Could not generate a preview question.");
        }

        // Ignore a response that was aborted or overtaken, and one whose
        // content the editor has moved on from.
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        if (contentKeyRef.current !== key) {
          // The editor moved on while this request was in flight. Settle the
          // box instead of leaving a loading skeleton that nothing will finish.
          setState((previous) =>
            previous.key === key && previous.status === "loading"
              ? { ...previous, status: "ready" }
              : previous,
          );
          return;
        }

        setCachedFieldQuestion(key, question);
        lastSuccessKeyRef.current = key;
        setState({ status: "ready", question, error: null, key });
      } catch (error) {
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        if (contentKeyRef.current !== key) {
          // The editor moved on while this request was in flight. Settle the
          // box instead of leaving a loading skeleton that nothing will finish.
          setState((previous) =>
            previous.key === key && previous.status === "loading"
              ? { ...previous, status: "ready" }
              : previous,
          );
          return;
        }

        setState((previous) => ({
          status: "error",
          question: getCachedFieldQuestion(key) ?? previous.question,
          error:
            error instanceof Error
              ? error.message
              : "Could not generate a preview question.",
          key,
        }));
      } finally {
        if (inFlightKeyRef.current === key) {
          inFlightKeyRef.current = null;
        }
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    })();

    return () => {
      controller.abort();
      if (requestSeqRef.current === seq) {
        requestSeqRef.current += 1;
      }
    };
  }, [formFieldId, isOpen, requestNonce]);

  const requestPreviewForCurrentContent = useCallback(
    (reason: FieldQuestionPreviewRequestReason) => {
      const requestedKey = contentKeyRef.current;
      if (
        !shouldRequestFieldQuestionPreview({
          reason,
          isOpen,
          canPreview: canPreviewRef.current,
          contentKey: requestedKey,
          lastSuccessKey: lastSuccessKeyRef.current,
          inFlightKey: inFlightKeyRef.current,
        })
      ) {
        return;
      }

      forceNextRef.current = reason === "manual";
      setRequestNonce((nonce) => nonce + 1);
    },
    [isOpen],
  );

  const preview = useCallback(() => {
    if (!isOpen) {
      setIsOpen(true);
      return;
    }
    forceNextRef.current = false;
    setRequestNonce((nonce) => nonce + 1);
  }, [isOpen]);

  const regenerate = useCallback(() => {
    requestPreviewForCurrentContent("manual");
  }, [requestPreviewForCurrentContent]);

  const onContentBlur = useCallback(() => {
    requestPreviewForCurrentContent("blur");
  }, [requestPreviewForCurrentContent]);

  const isStale = Boolean(state.question) && state.key !== contentKey;

  return {
    isOpen,
    state,
    canPreview,
    isStale,
    preview,
    regenerate,
    onContentBlur,
  };
}

export type FieldQuestionPreviewController = ReturnType<
  typeof useFieldQuestionPreview
>;
