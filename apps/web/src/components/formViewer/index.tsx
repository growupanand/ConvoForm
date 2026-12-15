"use client";

import { useCallback } from "react";

import { AskScreen } from "@/components/formViewer/askScreen";
import { EndScreen } from "@/components/formViewer/endScreen";
import { ErrorDisplay } from "@/components/formViewer/errorDisplay";
import { LanguageSwitcher } from "@/components/formViewer/languageSwitcher";
import { TopProgressBar } from "@/components/formViewer/topProgressBar";
import { WelcomeScreen } from "@/components/formViewer/welcomeScreen";
import { useFormContext } from "./formContext";
import { getFormDesignCssVariables } from "./formDesignStyles";

export function FormViewer() {
  const {
    currentSection,
    setCurrentSection,
    convoFormHook,
    currentFormDesign,
    endScreenMessage,
    progress: totalSubmissionProgress,
    form,
    error,
    clearError,
    formText,
  } = useFormContext();

  const {
    submitAnswer,
    currentQuestionText,
    chatStatus,
    conversation,
    initializeConversation,
  } = convoFormHook;

  const isBusy = chatStatus === "streaming" || chatStatus === "submitted";
  const currentField = conversation?.formFieldResponses.find(
    (field: { id: any }) => field.id === conversation?.currentFieldId,
  );

  const shouldShowProgressBar = currentSection === "questions-screen";

  const handleCTAClick = useCallback(async () => {
    try {
      await initializeConversation();
    } catch (error) {
      console.log({ error });
    }
  }, [initializeConversation]);

  const handlePostCTAClick = useCallback(
    () => setCurrentSection("questions-screen"),
    [],
  );

  const handleResetForm = useCallback(() => {
    convoFormHook.resetConversation();
    setCurrentSection("landing-screen");
  }, [convoFormHook, setCurrentSection]);

  return (
    <div
      className="relative w-full h-full  flex flex-col"
      style={getFormDesignCssVariables(currentFormDesign.theme)}
    >
      <LanguageSwitcher />
      {shouldShowProgressBar && (
        <TopProgressBar
          totalProgressPercentage={totalSubmissionProgress * 100}
          onReset={handleResetForm}
        />
      )}
      <div className="flex-1 relative">
        {/* Show error display when an error occurs */}
        {error ? (
          <ErrorDisplay
            error={error}
            onRetry={clearError}
            fontColor={currentFormDesign.fontColor}
          />
        ) : (
          <>
            {((currentSection as string) === "" ||
              currentSection === "landing-screen" ||
              currentSection === "default-screen") && (
              <WelcomeScreen
                onCTAClick={handleCTAClick}
                postCTAClick={handlePostCTAClick}
                title={formText.welcomeScreenTitle}
                message={formText.welcomeScreenMessage}
                CTALabel={formText.welcomeScreenCTALabel}
                fontColor={currentFormDesign.fontColor}
              />
            )}

            {currentSection === "questions-screen" && (
              <AskScreen
                currentQuestion={currentQuestionText}
                isFormBusy={isBusy}
                submitAnswer={submitAnswer}
                currentField={currentField}
                fontColor={currentFormDesign.fontColor}
              />
            )}
            {currentSection === "ending-screen" && (
              <EndScreen
                endScreenMessage={endScreenMessage}
                endScreenCTALabel={formText.endScreenCTALabel || undefined}
                endScreenCTAUrl={form.endScreenCTAUrl || undefined}
                fontColor={currentFormDesign.fontColor}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
