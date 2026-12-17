"use client";

import type { DesignPreviewDraft } from "@/components/formViewer/designDraftOverlay";
import { useFormContext } from "@/components/formViewer/formContext";
import type { FormField } from "@convoform/db/src/schema";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import {
  buildFieldQuestionPreviewKey,
  getCachedFieldQuestion,
  setCachedFieldQuestion,
} from "./fieldQuestionPreviewCache";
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
  const translations = form.translations ?? {};
  const canPreview =
    fieldName.trim().length > 0 && fieldDescription.trim().length > 0;

  const contentKey = useMemo(
    () =>
      buildFieldQuestionPreviewKey({
        fieldId: formFieldId,
        language,
        overview,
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

  const contentKeyRef = useRef(contentKey);
  const formIdRef = useRef(form.id);
  const languageRef = useRef(language);
  const draftRef = useRef(draft);

  contentKeyRef.current = contentKey;
  formIdRef.current = form.id;
  languageRef.current = language;
  draftRef.current = draft;

  useEffect(() => {
    requestSeqRef.current += 1;
    setIsOpen(false);
    setState(INITIAL_STATE);
  }, [formFieldId]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const seq = ++requestSeqRef.current;
    const key = contentKey;
    const force = forceNextRef.current;
    forceNextRef.current = false;

    const invalidate = () => {
      if (requestSeqRef.current === seq) {
        requestSeqRef.current += 1;
      }
    };

    if (!canPreview) {
      setState({ status: "empty", question: null, error: null, key });
      return invalidate;
    }

    const cachedQuestion = getCachedFieldQuestion(key);
    if (!force && cachedQuestion !== undefined) {
      setState({
        status: "ready",
        question: cachedQuestion,
        error: null,
        key,
      });
      return invalidate;
    }

    setState((previous) => ({
      status: "loading",
      question:
        cachedQuestion ?? (previous.key === key ? previous.question : null),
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

        // Ignore a response that arrives after the field content changed.
        if (seq !== requestSeqRef.current || contentKeyRef.current !== key) {
          return;
        }

        setCachedFieldQuestion(key, question);
        setState({ status: "ready", question, error: null, key });
      } catch (error) {
        if (seq !== requestSeqRef.current || contentKeyRef.current !== key) {
          return;
        }

        setState({
          status: "error",
          question: getCachedFieldQuestion(key) ?? null,
          error:
            error instanceof Error
              ? error.message
              : "Could not generate a preview question.",
          key,
        });
      }
    })();

    return invalidate;
  }, [canPreview, contentKey, formFieldId, isOpen, requestNonce]);

  const preview = useCallback(() => {
    if (!isOpen) {
      setIsOpen(true);
      return;
    }
    forceNextRef.current = false;
    setRequestNonce((nonce) => nonce + 1);
  }, [isOpen]);

  const regenerate = useCallback(() => {
    forceNextRef.current = true;
    setRequestNonce((nonce) => nonce + 1);
  }, []);

  return {
    isOpen,
    state,
    canPreview,
    preview,
    regenerate,
  };
}
