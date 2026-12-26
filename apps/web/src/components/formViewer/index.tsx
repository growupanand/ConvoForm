"use client";

import { BLUR, DISTANCE, DURATION, EASE } from "@/lib/motion";
import {
  AnimatePresence,
  type Variants,
  motion,
  useReducedMotion,
} from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { AskScreen } from "@/components/formViewer/askScreen";
import { EndScreen } from "@/components/formViewer/endScreen";
import { ErrorDisplay } from "@/components/formViewer/errorDisplay";
import { LanguageSwitcher } from "@/components/formViewer/languageSwitcher";
import { TopProgressBar } from "@/components/formViewer/topProgressBar";
import { WelcomeScreen } from "@/components/formViewer/welcomeScreen";
import { useFormContext } from "./formContext";
import { getFormDesignCssVariables } from "./formDesignStyles";

const SCREEN_ORDER = {
  welcome: 0,
  questions: 1,
  ending: 2,
} as const;

type ViewerScreen = keyof typeof SCREEN_ORDER;

/** transitions.dev "page side-by-side" recipe, driven by motion/react. */
const screenVariants: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? DISTANCE.base : -DISTANCE.base,
    filter: `blur(${BLUR.medium}px)`,
  }),
  center: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: { duration: DURATION.fast, ease: EASE.smoothOut },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? -DISTANCE.base : DISTANCE.base,
    filter: `blur(${BLUR.medium}px)`,
    pointerEvents: "none",
    transition: { duration: DURATION.fast, ease: EASE.smoothOut },
  }),
};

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
    t,
    trackViewerEvent,
  } = useFormContext();
  const shouldReduceMotion = useReducedMotion();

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

  const activeScreen: ViewerScreen | null =
    (currentSection as string) === "" || currentSection === "landing-screen"
      ? "welcome"
      : currentSection === "questions-screen"
        ? "questions"
        : currentSection === "ending-screen"
          ? "ending"
          : null;

  const [navigation, setNavigation] = useState<{
    screen: ViewerScreen | null;
    direction: number;
  }>({ screen: activeScreen, direction: 1 });

  const direction =
    navigation.screen === activeScreen
      ? navigation.direction
      : activeScreen !== null && navigation.screen !== null
        ? SCREEN_ORDER[activeScreen] >= SCREEN_ORDER[navigation.screen]
          ? 1
          : -1
        : 1;

  if (navigation.screen !== activeScreen) {
    setNavigation({ screen: activeScreen, direction });
  }

  // Once per visit to a screen, also when React runs the effect twice.
  const trackedScreenRef = useRef<ViewerScreen | null>(null);
  useEffect(() => {
    if (trackedScreenRef.current === activeScreen) return;
    trackedScreenRef.current = activeScreen;

    if (activeScreen === "welcome") trackViewerEvent("landingScreen:view");
    if (activeScreen === "ending") trackViewerEvent("endScreen:view");
  }, [activeScreen, trackViewerEvent]);

  const handleCTAClick = useCallback(async () => {
    trackViewerEvent("landingScreen:start");
    try {
      await initializeConversation();
    } catch (error) {
      console.log({ error });
    }
  }, [initializeConversation, trackViewerEvent]);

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
          activeScreen && (
            <AnimatePresence initial={false} custom={direction} mode="sync">
              <motion.div
                key={activeScreen}
                custom={direction}
                variants={screenVariants}
                initial={shouldReduceMotion ? false : "enter"}
                animate="center"
                exit={shouldReduceMotion ? undefined : "exit"}
                className="absolute inset-0"
              >
                {activeScreen === "welcome" && (
                  <WelcomeScreen
                    onCTAClick={handleCTAClick}
                    postCTAClick={handlePostCTAClick}
                    title={formText.welcomeScreenTitle}
                    message={formText.welcomeScreenMessage}
                    CTALabel={
                      formText.welcomeScreenCTALabel.trim() ||
                      t("welcome.defaultCTALabel")
                    }
                    fontColor={currentFormDesign.fontColor}
                  />
                )}

                {activeScreen === "questions" && (
                  <AskScreen
                    currentQuestion={currentQuestionText}
                    isFormBusy={isBusy}
                    submitAnswer={submitAnswer}
                    currentField={currentField}
                    fontColor={currentFormDesign.fontColor}
                  />
                )}

                {activeScreen === "ending" && (
                  <EndScreen
                    endScreenMessage={endScreenMessage}
                    endScreenCTALabel={formText.endScreenCTALabel || undefined}
                    endScreenCTAUrl={form.endScreenCTAUrl || undefined}
                    fontColor={currentFormDesign.fontColor}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )
        )}
      </div>
    </div>
  );
}
