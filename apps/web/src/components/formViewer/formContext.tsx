"use client";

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
  getFormLanguages,
  getLanguageInfo,
} from "@convoform/db/src/schema/forms/languages";
import {
  resolveFieldText,
  resolveFormText,
} from "@convoform/db/src/schema/forms/translations";
import { type UseConvoFormReturnType, useConvoForm } from "@convoform/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { FormDesignProvider, useFormDesign } from "./formDesignContext";

type FormContext = {
  currentSection: FormSections;
  setCurrentSection: (section: FormSections) => void;
  convoFormHook: UseConvoFormReturnType;
  currentFormDesign: FormDesignRenderSchema;
  endScreenMessage: string;
  progress: number;
  form: Form;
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
};

const formContext = createContext<FormContext | undefined>(undefined);

type ContextProps = {
  children: React.ReactNode;
  form: Form;
  disableFetchFormDesign?: boolean;
  /** Published design passed from the server so the viewer does not query it. */
  initialFormDesigns?: FormDesignLike[];
  isOwnerPreview?: boolean;
  /** Editor preview only: server reads the draft instead of the published version. */
  isDraftPreview?: boolean;
  /** Language resolved on the server from `?lang` / `Accept-Language`. */
  initialLanguage?: LanguageCode;
};

function FormContextProviderInner({
  children,
  form,
  isOwnerPreview,
  isDraftPreview,
  initialLanguage,
}: Readonly<ContextProps>) {
  const [currentSection, setCurrentSection] =
    useState<FormSections>(DEFAULT_FORM_SECTION);
  const [language, setLanguageState] = useState<LanguageCode>(
    initialLanguage ?? form.defaultLanguage ?? "en",
  );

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
    () => readTrackingParamsFromLocation(form.hiddenFields),
    [form.hiddenFields],
  );

  const convoFormHook = useConvoForm({
    formId: form.id,
    isOwnerPreview,
    isDraftPreview,
    language,
    trackingParams,
    logger, // Pass logger for client-side TTFB tracking
    tracer, // Pass tracer for distributed tracing
  });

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
    () => resolveFormText(form, language),
    [form, language],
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
    [convoFormHook.conversation, language],
  );

  // In form editor when user click on questions section, we should start conversation
  useEffect(() => {
    if (
      currentSection === "questions-screen" &&
      (conversationState === "idle" || isFormSubmissionFinished)
    ) {
      initializeConversation();
    }
  }, [currentSection, form]);

  useEffect(() => {
    // If user only changed form design, We don't want to regenerate question,
    // this will save unnecessary AI API calls
    if (currentSection !== "questions-screen") {
      resetConversation();
    }
  }, [form]);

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
      }}
    >
      {children}
    </formContext.Provider>
  );
}

export function FormContextProvider({
  children,
  form,
  disableFetchFormDesign,
  initialFormDesigns,
  isOwnerPreview,
  isDraftPreview,
  initialLanguage,
}: Readonly<ContextProps>) {
  return (
    <FormDesignProvider
      formId={form.id}
      disableFetchFormDesign={disableFetchFormDesign}
      initialFormDesigns={initialFormDesigns}
    >
      <FormContextProviderInner
        form={form}
        isOwnerPreview={isOwnerPreview}
        isDraftPreview={isDraftPreview}
        initialLanguage={initialLanguage}
      >
        {children}
      </FormContextProviderInner>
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
