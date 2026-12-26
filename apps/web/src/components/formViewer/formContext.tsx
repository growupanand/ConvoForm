"use client";

import {
  type UseConvoFormReturnType,
  useConvoForm,
} from "@/hooks/useConvoForm";
import {
  type ViewerEventName,
  type ViewerEventProperties,
  captureViewerEvent,
} from "@/lib/analytics/viewerEvents";
import { createNextjsLogger, createNextjsTracer } from "@/lib/logger";
import { readTrackingParamsFromLocation } from "@/lib/trackingParams";
import { type ViewerTranslator, createTranslator } from "@convoform/common";
import type {
  Form,
  FormDesignLike,
  FormDesignRenderSchema,
  LanguageCode,
  ResolvedFieldText,
  ResolvedFormText,
  TranslationField,
} from "@convoform/db/src/schema";
import {
  DEFAULT_FORM_SECTION,
  type FormSections,
} from "@convoform/db/src/schema/formDesigns/constants";
import {
  getSampleHiddenFieldValues,
  personalizeFormText,
} from "@convoform/db/src/schema/forms/hiddenFieldPlaceholders";
import {
  getFormLanguages,
  getLanguageInfo,
} from "@convoform/db/src/schema/forms/languages";
import {
  resolveFieldText,
  resolveFormText,
} from "@convoform/db/src/schema/forms/translations";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type DesignPreviewDraft,
  type FormDraftFieldsPatch,
  type FormFieldDraftPatch,
  type ViewerForm,
  buildEffectiveDesignForm,
  mergeFieldDraft,
} from "./designDraftOverlay";
import { FormDesignProvider, useFormDesign } from "./formDesignContext";
import { type MockConvoFormSource, useMockConvoForm } from "./useMockConvoForm";
import { usePreviewConvoForm } from "./usePreviewConvoForm";

/** Editor preview modes: local design preview or today's live AI preview. */
export type PreviewMode = "design" | "ai";

type FormContext = {
  currentSection: FormSections;
  setCurrentSection: (section: FormSections) => void;
  convoFormHook: UseConvoFormReturnType;
  currentFormDesign: FormDesignRenderSchema;
  endScreenMessage: string;
  progress: number;
  form: ViewerForm;
  /** Error from conversation service (e.g., rate limit errors) */
  error: Error | undefined;
  /** Clear the current error */
  clearError: () => void;
  /** Current respondent language. */
  language: LanguageCode;
  /** Change the viewer language. Only possible before the conversation starts. */
  setLanguage: (language: LanguageCode) => Promise<void>;
  /** Languages the respondent may choose, default first. */
  languages: LanguageCode[];
  dir: "ltr" | "rtl";
  t: ViewerTranslator["t"];
  tPlural: ViewerTranslator["tPlural"];
  translator: ViewerTranslator;
  formText: ResolvedFormText;
  resolveField: (field: TranslationField) => ResolvedFieldText;
  /** Set only in the editor; undefined for the public viewer and landing demo. */
  previewMode?: PreviewMode;
  /** Design preview only: jump directly to a field. */
  selectPreviewField?: (fieldId: string) => void;
  /** Editor only: overlay live in-memory form copy edits onto the design preview. */
  updateFormDraft: (patch: FormDraftFieldsPatch) => void;
  clearFormDraft: (keys: (keyof FormDraftFieldsPatch)[]) => void;
  /** Editor only: overlay live in-memory field edits onto the design preview. */
  updateFieldDraft: (fieldId: string, patch: FormFieldDraftPatch) => void;
  clearFieldDraft: (fieldId: string) => void;
  /** Inline field description edits, kept separate from the edit sheet draft. */
  updateFieldDescriptionDraft: (fieldId: string, description: string) => void;
  clearFieldDescriptionDraft: (fieldId: string) => void;
  getFieldDraft: (fieldId: string) => FormFieldDraftPatch | undefined;
  /** Editor only: overlay local field ordering onto the design preview. */
  updateFieldOrderDraft: (order: string[]) => void;
  /** Editor only: unsaved design draft sent with stateless preview requests. */
  previewDraft: DesignPreviewDraft;
  /** Does nothing outside the public form page. */
  trackViewerEvent: (
    eventName: ViewerEventName,
    properties?: ViewerEventProperties,
  ) => void;
};

/** Set only by the public form page; previews and the demo are not tracked. */
export type ViewerAnalytics = { formVersionId: string | null };

const formContext = createContext<FormContext | undefined>(undefined);

type ContextProps = {
  children: React.ReactNode;
  form: Form;
  disableFetchFormDesign?: boolean;
  /** Published design passed from the server so the viewer does not query it. */
  initialFormDesigns?: FormDesignLike[];
  /** Editor preview only: server reads the draft instead of the published version. */
  isDraftPreview?: boolean;
  /** Language resolved on the server from `?lang` / `Accept-Language`. */
  initialLanguage?: LanguageCode;
  /** Hidden field values read on the server, so the first paint has them. */
  initialTrackingParams?: Record<string, string>;
  /** Editor preview only: design preview (default) or real AI preview. */
  previewMode?: PreviewMode;
  viewerAnalytics?: ViewerAnalytics;
};

function FormContextProviderInner({
  children,
  form,
  currentSection,
  setCurrentSection,
  language,
  setLanguageState,
  trackingParams,
  convoFormHook,
  previewMode,
  selectPreviewField,
  updateFormDraft,
  clearFormDraft,
  updateFieldDraft,
  clearFieldDraft,
  updateFieldDescriptionDraft,
  clearFieldDescriptionDraft,
  getFieldDraft,
  updateFieldOrderDraft,
  previewDraft,
  viewerAnalytics,
}: Readonly<{
  children: React.ReactNode;
  form: ViewerForm;
  currentSection: FormSections;
  setCurrentSection: (section: FormSections) => void;
  language: LanguageCode;
  setLanguageState: (language: LanguageCode) => void;
  trackingParams: Record<string, string>;
  convoFormHook: UseConvoFormReturnType;
  previewMode?: PreviewMode;
  selectPreviewField?: (fieldId: string) => void;
  updateFormDraft: (patch: FormDraftFieldsPatch) => void;
  clearFormDraft: (keys: (keyof FormDraftFieldsPatch)[]) => void;
  updateFieldDraft: (fieldId: string, patch: FormFieldDraftPatch) => void;
  clearFieldDraft: (fieldId: string) => void;
  updateFieldDescriptionDraft: (fieldId: string, description: string) => void;
  clearFieldDescriptionDraft: (fieldId: string) => void;
  getFieldDraft: (fieldId: string) => FormFieldDraftPatch | undefined;
  updateFieldOrderDraft: (order: string[]) => void;
  previewDraft: DesignPreviewDraft;
  viewerAnalytics?: ViewerAnalytics;
}>) {
  const {
    resetConversation,
    initializeConversation,
    progress,
    conversationState,
    error,
  } = convoFormHook;

  const isFormSubmissionFinished = conversationState === "completed";

  const { getCurrentSectionFormDesign } = useFormDesign();

  const currentFormDesign = getCurrentSectionFormDesign(currentSection);

  const translator = useMemo(() => createTranslator(language), [language]);
  const formText = useMemo(
    () =>
      personalizeFormText(
        resolveFormText(form, language),
        form.hiddenFields,
        // The editor has no share link, so its preview shows sample values.
        previewMode
          ? getSampleHiddenFieldValues(form.hiddenFields)
          : trackingParams,
      ),
    [form, language, previewMode, trackingParams],
  );
  const resolveField = useCallback(
    (field: TranslationField) => resolveFieldText(form, language, field),
    [form, language],
  );
  const languages = useMemo(() => getFormLanguages(form), [form]);
  const dir = getLanguageInfo(language)?.dir ?? "ltr";

  const endScreenMessage =
    form.showCustomEndScreenMessage && formText.customEndScreenMessage
      ? formText.customEndScreenMessage
      : translator.t("end.defaultMessage");

  const setLanguage = useCallback(
    async (nextLanguage: LanguageCode) => {
      if (nextLanguage === language) return;

      // The language is part of the conversation. It is chosen on the welcome
      // screen and then fixed, so a question can never be re-asked mid-form.
      if (convoFormHook.conversation) return;

      setLanguageState(nextLanguage);
    },
    [convoFormHook.conversation, language, setLanguageState],
  );

  const { conversation } = convoFormHook;
  const formVersionId = viewerAnalytics?.formVersionId ?? null;
  const isTracked = viewerAnalytics !== undefined;
  const trackViewerEvent = useCallback<FormContext["trackViewerEvent"]>(
    (eventName, properties) => {
      if (!isTracked) return;

      captureViewerEvent(
        eventName,
        {
          formId: form.id,
          formVersionId: conversation?.formVersionId ?? formVersionId,
          organizationId: form.organizationId,
          conversationId: conversation?.id ?? null,
          hiddenFieldNames: Object.keys(trackingParams).sort(),
          isUserEmployee: conversation?.metaData?.isUserEmployee === true,
        },
        properties,
      );
    },
    [
      isTracked,
      formVersionId,
      form.id,
      form.organizationId,
      conversation?.id,
      conversation?.formVersionId,
      conversation?.metaData?.isUserEmployee,
      trackingParams,
    ],
  );

  // In form editor when user click on questions section, we should start conversation
  useEffect(() => {
    if (
      currentSection === "questions-screen" &&
      (conversationState === "idle" || isFormSubmissionFinished)
    ) {
      initializeConversation();
    }
  }, [currentSection, form, previewMode]);

  useEffect(() => {
    // If user only changed form design, We don't want to regenerate question,
    // this will save unnecessary AI API calls
    if (currentSection !== "questions-screen") {
      resetConversation();
    }
  }, [form, previewMode]);

  useEffect(() => {
    // Returning to the welcome screen in a preview should start a fresh
    // preview so the language can be switched again.
    if (
      previewMode &&
      ((currentSection as string) === "" || currentSection === "landing-screen")
    ) {
      resetConversation();
    }
  }, [previewMode, currentSection]);

  // Once form submission is finished, we should show ending screen
  useEffect(() => {
    if (isFormSubmissionFinished) {
      setCurrentSection("ending-screen");
    }
  }, [isFormSubmissionFinished]);

  return (
    <formContext.Provider
      value={{
        currentSection,
        setCurrentSection,
        convoFormHook,
        currentFormDesign,
        endScreenMessage,
        progress,
        form,
        error,
        clearError: resetConversation,
        language,
        setLanguage,
        languages,
        dir,
        t: translator.t,
        tPlural: translator.tPlural,
        translator,
        formText,
        resolveField,
        previewMode,
        selectPreviewField,
        updateFormDraft,
        clearFormDraft,
        updateFieldDraft,
        clearFieldDraft,
        updateFieldDescriptionDraft,
        clearFieldDescriptionDraft,
        getFieldDraft,
        updateFieldOrderDraft,
        previewDraft,
        trackViewerEvent,
      }}
    >
      {children}
    </formContext.Provider>
  );
}

function FormContextProviderContent({
  children,
  form,
  isDraftPreview,
  initialLanguage,
  initialTrackingParams,
  previewMode,
  viewerAnalytics,
}: Readonly<
  Omit<ContextProps, "disableFetchFormDesign" | "initialFormDesigns">
>) {
  const [currentSection, setCurrentSection] =
    useState<FormSections>(DEFAULT_FORM_SECTION);
  const [language, setLanguageState] = useState<LanguageCode>(
    initialLanguage ?? form.defaultLanguage ?? "en",
  );
  const [formDraft, setFormDraft] = useState<FormDraftFieldsPatch>({});
  const [fieldDrafts, setFieldDrafts] = useState<
    Record<string, FormFieldDraftPatch>
  >({});
  const [fieldDescriptionDrafts, setFieldDescriptionDrafts] = useState<
    Record<string, string>
  >({});
  const [fieldOrderDraft, setFieldOrderDraft] = useState<string[] | null>(null);

  const updateFormDraft = useCallback((patch: FormDraftFieldsPatch) => {
    setFormDraft((previous) => {
      const changed = (
        Object.entries(patch) as [keyof FormDraftFieldsPatch, unknown][]
      ).some(([key, value]) => previous[key] !== value);
      return changed ? { ...previous, ...patch } : previous;
    });
  }, []);

  const clearFormDraft = useCallback((keys: (keyof FormDraftFieldsPatch)[]) => {
    setFormDraft((previous) => {
      if (!keys.some((key) => key in previous)) {
        return previous;
      }
      const next = { ...previous };
      for (const key of keys) {
        delete next[key];
      }
      return next;
    });
  }, []);

  const updateFieldDraft = useCallback(
    (fieldId: string, patch: FormFieldDraftPatch) => {
      setFieldDrafts((previous) => {
        const existing = previous[fieldId];
        if (
          existing &&
          (Object.keys(patch) as (keyof FormFieldDraftPatch)[]).every(
            (key) => existing[key] === patch[key],
          )
        ) {
          return previous;
        }
        return {
          ...previous,
          [fieldId]: { ...existing, ...patch },
        };
      });
    },
    [],
  );

  const clearFieldDraft = useCallback((fieldId: string) => {
    setFieldDrafts((previous) => {
      if (!(fieldId in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[fieldId];
      return next;
    });
  }, []);

  const updateFieldDescriptionDraft = useCallback(
    (fieldId: string, description: string) => {
      setFieldDescriptionDrafts((previous) => {
        if (previous[fieldId] === description) {
          return previous;
        }
        return { ...previous, [fieldId]: description };
      });
    },
    [],
  );

  const clearFieldDescriptionDraft = useCallback((fieldId: string) => {
    setFieldDescriptionDrafts((previous) => {
      if (!(fieldId in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[fieldId];
      return next;
    });
  }, []);

  const getFieldDraft = useCallback(
    (fieldId: string): FormFieldDraftPatch | undefined =>
      mergeFieldDraft(fieldDescriptionDrafts[fieldId], fieldDrafts[fieldId]),
    [fieldDrafts, fieldDescriptionDrafts],
  );

  const updateFieldOrderDraft = useCallback((order: string[]) => {
    setFieldOrderDraft((previous) => {
      if (
        previous &&
        previous.length === order.length &&
        previous.every((fieldId, index) => fieldId === order[index])
      ) {
        return previous;
      }
      return [...order];
    });
  }, []);

  const effectiveDesignForm = useMemo<ViewerForm>(
    () =>
      buildEffectiveDesignForm({
        form: form as ViewerForm,
        formDraft,
        fieldDrafts,
        fieldDescriptionDrafts,
        fieldOrderDraft,
      }),
    [fieldDrafts, fieldDescriptionDrafts, fieldOrderDraft, form, formDraft],
  );

  const previewDraft = useMemo<DesignPreviewDraft>(
    () => ({
      formDraft,
      fieldDrafts,
      fieldDescriptionDrafts,
      fieldOrderDraft,
    }),
    [fieldDrafts, fieldDescriptionDrafts, fieldOrderDraft, formDraft],
  );

  const activeForm =
    previewMode === "design" || previewMode === "ai"
      ? effectiveDesignForm
      : form;

  // Create client-side logger and tracer instances
  const logger = useMemo(() => createNextjsLogger(), []);
  const tracer = useMemo(
    () =>
      process.env.NODE_ENV === "development"
        ? createNextjsTracer("convoform-react-client")
        : undefined,
    [],
  );

  const trackingParams = useMemo(
    () =>
      initialTrackingParams ??
      readTrackingParamsFromLocation(form.hiddenFields),
    [form.hiddenFields, initialTrackingParams],
  );

  const liveConvoFormHook = useConvoForm({
    formId: form.id,
    isDraftPreview,
    language,
    trackingParams,
    logger, // Pass logger for client-side TTFB tracking
    tracer, // Pass tracer for distributed tracing
  });
  const designConvoFormHook = useMockConvoForm(
    effectiveDesignForm as MockConvoFormSource,
  );
  const previewConvoFormHook = usePreviewConvoForm({
    form: effectiveDesignForm,
    draft: previewDraft,
    language,
    logger,
    tracer,
  });

  const convoFormHook =
    previewMode === "design"
      ? designConvoFormHook
      : previewMode === "ai"
        ? previewConvoFormHook
        : liveConvoFormHook;

  const previousPreviewModeRef = useRef(previewMode);
  useEffect(() => {
    const previousPreviewMode = previousPreviewModeRef.current;
    if (previousPreviewMode === previewMode) {
      return;
    }
    previousPreviewModeRef.current = previewMode;

    if (previousPreviewMode === "ai" && previewMode !== "ai") {
      void previewConvoFormHook.resetConversation();
    }

    if (previewMode === "ai" && currentSection === "ending-screen") {
      // A design-preview ending screen has no live session behind it. Land the
      // AI preview on the welcome screen so a fresh test can be started.
      setCurrentSection("landing-screen");
    }
  }, [
    previewMode,
    currentSection,
    previewConvoFormHook.resetConversation,
    setCurrentSection,
  ]);

  return (
    <FormContextProviderInner
      form={activeForm}
      currentSection={currentSection}
      setCurrentSection={setCurrentSection}
      language={language}
      setLanguageState={setLanguageState}
      trackingParams={trackingParams}
      convoFormHook={convoFormHook}
      previewMode={previewMode}
      selectPreviewField={
        previewMode === "design" ? designConvoFormHook.selectField : undefined
      }
      updateFormDraft={updateFormDraft}
      clearFormDraft={clearFormDraft}
      updateFieldDraft={updateFieldDraft}
      clearFieldDraft={clearFieldDraft}
      updateFieldDescriptionDraft={updateFieldDescriptionDraft}
      clearFieldDescriptionDraft={clearFieldDescriptionDraft}
      getFieldDraft={getFieldDraft}
      updateFieldOrderDraft={updateFieldOrderDraft}
      previewDraft={previewDraft}
      viewerAnalytics={viewerAnalytics}
    >
      {children}
    </FormContextProviderInner>
  );
}

export function FormContextProvider({
  children,
  form,
  disableFetchFormDesign,
  initialFormDesigns,
  isDraftPreview,
  initialLanguage,
  initialTrackingParams,
  previewMode,
  viewerAnalytics,
}: Readonly<ContextProps>) {
  return (
    <FormDesignProvider
      formId={form.id}
      disableFetchFormDesign={disableFetchFormDesign}
      initialFormDesigns={initialFormDesigns}
    >
      <FormContextProviderContent
        form={form}
        isDraftPreview={isDraftPreview}
        initialLanguage={initialLanguage}
        initialTrackingParams={initialTrackingParams}
        previewMode={previewMode}
        viewerAnalytics={viewerAnalytics}
      >
        {children}
      </FormContextProviderContent>
    </FormDesignProvider>
  );
}

export function useFormContext() {
  const context = useContext(formContext);
  if (context === undefined) {
    throw new Error("useFormViewer must be used within a FormContextProvider");
  }
  return context;
}
