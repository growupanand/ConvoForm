"use client";

import type { UseConvoFormReturnType } from "@/hooks/useConvoForm";
import type {
  CoreConversation,
  Form,
  FormField,
} from "@convoform/db/src/schema";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  INITIAL_MOCK_CONVO_FORM_STATE,
  type MockConvoFormState,
  advanceMockConvoForm,
  getMockConvoFormProgress,
  getOrderedMockFields,
  initializeMockConvoForm,
  reconcileMockConvoForm,
  resetMockConvoForm,
  selectMockConvoFormField,
} from "./mockConvoFormSteps";
import { buildSampleQuestion } from "./sampleQuestion";

const EMPTY_MESSAGES: UseConvoFormReturnType["messages"] = [];

export type MockConvoFormHook = UseConvoFormReturnType & {
  /** Jump directly to a field in the design preview. */
  selectField: (fieldId: string) => void;
};

export type MockConvoFormSource = Form & {
  formFields: readonly FormField[];
};

/**
 * In-browser data source for the editor's design preview. It has the same
 * shape as `useConvoForm`, but never calls the conversation API or AI: each
 * answer simply advances to the next draft field.
 */
export function useMockConvoForm(form: MockConvoFormSource): MockConvoFormHook {
  const orderedFields = useMemo(() => getOrderedMockFields(form), [form]);
  const fieldIds = useMemo(
    () => orderedFields.map((field) => field.id),
    [orderedFields],
  );
  const [state, setState] = useState<MockConvoFormState>(
    INITIAL_MOCK_CONVO_FORM_STATE,
  );

  useEffect(() => {
    setState((previous) => reconcileMockConvoForm(previous, fieldIds));
  }, [fieldIds]);

  const activeFieldId = useMemo(() => {
    if (state.status !== "inProgress") {
      return null;
    }

    if (state.currentFieldId && fieldIds.includes(state.currentFieldId)) {
      return state.currentFieldId;
    }

    return fieldIds[0] ?? null;
  }, [fieldIds, state.currentFieldId, state.status]);

  const initializeConversation = useCallback(async () => {
    setState(initializeMockConvoForm(fieldIds));
  }, [fieldIds]);

  const resetConversation = useCallback(async () => {
    setState(resetMockConvoForm());
  }, []);

  const submitAnswer = useCallback(
    async (_answerText: string) => {
      setState((previous) => advanceMockConvoForm(previous, fieldIds));
    },
    [fieldIds],
  );

  const switchLanguage = useCallback(async (_language: string) => {
    // Sample questions are always built from the draft field text.
  }, []);

  const selectField = useCallback(
    (fieldId: string) => {
      setState((previous) =>
        selectMockConvoFormField(previous, fieldId, fieldIds),
      );
    },
    [fieldIds],
  );

  const currentQuestionText = useMemo(() => {
    if (state.status !== "inProgress" || !activeFieldId) {
      return null;
    }

    const currentField = orderedFields.find(
      (field) => field.id === activeFieldId,
    );
    return currentField ? buildSampleQuestion(currentField) : null;
  }, [activeFieldId, orderedFields, state.status]);

  const conversation = useMemo<CoreConversation | null>(() => {
    if (state.status === "idle") {
      return null;
    }

    const now = new Date();
    const isCompleted = state.status === "completed";

    return {
      id: "design-preview",
      name: form.name,
      transcript: [],
      formFieldResponses: orderedFields.map((field) => ({
        id: field.id,
        fieldName: field.fieldName,
        fieldDescription: field.fieldDescription,
        fieldConfiguration: field.fieldConfiguration,
        fieldValue: null,
      })),
      formOverview: form.overview,
      formId: form.id,
      formVersionId: null,
      organizationId: form.organizationId,
      finishedAt: isCompleted ? now : null,
      isInProgress: !isCompleted,
      metaData: {},
      currentFieldId: activeFieldId,
      channelType: null,
      channelSenderId: null,
      createdAt: now,
      updatedAt: now,
      form,
    } as CoreConversation;
  }, [activeFieldId, form, orderedFields, state.status]);

  const progress = useMemo(
    () =>
      getMockConvoFormProgress(
        { status: state.status, currentFieldId: activeFieldId },
        fieldIds,
      ),
    [activeFieldId, fieldIds, state.status],
  );

  return {
    initializeConversation,
    resetConversation,
    submitAnswer,
    switchLanguage,
    conversation,
    messages: EMPTY_MESSAGES,
    chatStatus: "ready",
    error: undefined,
    currentFieldId: activeFieldId,
    currentQuestionText,
    conversationState: state.status,
    progress,
    selectField,
  };
}
