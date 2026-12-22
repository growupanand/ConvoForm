import type { UseConvoFormReturnType } from "@/hooks/useConvoForm";
import type { ExtraStreamData } from "@convoform/db/src/schema";
import { Badge } from "@convoform/ui";
import { Loader2 } from "lucide-react";

import { DISTANCE, DURATION, EASE } from "@/lib/motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { TextStateSwap } from "../common/textStateSwap";
import { TypingCursor, TypingEffect } from "../common/typingEffect";
import { DynamicAnswerInput } from "./DynamicAnswerInput";
import { useFormContext } from "./formContext";

type Props = {
  isFormBusy: boolean;
  currentQuestion: string | null;
  submitAnswer: UseConvoFormReturnType["submitAnswer"];
  currentField: ExtraStreamData["currentField"];
  fontColor?: string;
};

export const AskScreen = ({
  isFormBusy,
  currentQuestion,
  submitAnswer,
  currentField,
  fontColor,
}: Props) => {
  const { t, resolveField, previewMode } = useFormContext();
  const shouldReduceMotion = useReducedMotion();
  const isDesignPreview = previewMode === "design";
  const displayField = currentField ? resolveField(currentField) : undefined;
  const isEmptyQuestion =
    currentQuestion === null || currentQuestion?.trim().length === 0;
  const isRepeatableGroup =
    currentField?.fieldConfiguration.inputType === "repeatableGroup";
  const isVideoField = currentField?.fieldConfiguration.inputType === "video";
  const isPhotoField = currentField?.fieldConfiguration.inputType === "photo";
  const [isQuestionSettled, setIsQuestionSettled] = useState(false);
  const [pendingAnswer, setPendingAnswer] = useState<string | null>(null);

  // The HTTP stream stays open after the question text has finished while the
  // server persists the answer. Show the input as soon as the text settles,
  // instead of waiting for the stream to close.
  useEffect(() => {
    if (isEmptyQuestion) {
      setIsQuestionSettled(false);
      return;
    }

    if (isDesignPreview) {
      setIsQuestionSettled(true);
      return;
    }

    if (isQuestionSettled) return;

    const timer = setTimeout(() => setIsQuestionSettled(true), 400);
    return () => clearTimeout(timer);
  }, [currentQuestion, isEmptyQuestion, isDesignPreview, isQuestionSettled]);

  // If the user submits while the previous stream is still persisting, queue
  // the answer and send it once the stream is ready. Starting a second request
  // early could load a stale conversation snapshot.
  useEffect(() => {
    if (isFormBusy || !pendingAnswer) return;

    const answer = pendingAnswer;
    setPendingAnswer(null);
    void submitAnswer(answer);
  }, [isFormBusy, pendingAnswer, submitAnswer]);

  const handleSubmitAnswer = async (answer: string) => {
    if (isFormBusy) {
      setPendingAnswer(answer);
      return;
    }

    await submitAnswer(answer);
  };

  const shouldShowAnswerInput =
    currentField &&
    (isRepeatableGroup || isDesignPreview || isQuestionSettled) &&
    !pendingAnswer;
  return (
    <motion.div
      className="h-full flex flex-col justify-center gap-y-4 max-lg:justify-start"
      layout="position"
      layoutDependency={isEmptyQuestion}
    >
      <div className="text-subtle-foreground font-medium max-lg:mt-10 text-xl text-left flex items-center gap-2">
        <TextStateSwap
          text={displayField?.fieldName ?? ""}
          instant={isDesignPreview}
        />
        {isRepeatableGroup && (
          <Badge
            variant="secondary"
            className="uppercase tracking-wider text-[11px]"
          >
            {t("ask.quickEntry")}
          </Badge>
        )}
      </div>
      {!isRepeatableGroup && (
        <div className="mb-10 w-full whitespace-pre-line text-left leading-[var(--cf-leading-question,1.5rem)] text-2xl lg:text-justify lg:leading-[var(--cf-leading-question-lg,1.75rem)] transition-colors duration-500">
          <AnimatePresence mode="wait">
            {isEmptyQuestion && !isDesignPreview && (
              <motion.div
                key="typing-cursor"
                initial={shouldReduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{
                  duration: shouldReduceMotion ? 0 : DURATION.quick,
                  ease: EASE.smoothOut,
                }}
              >
                <TypingCursor />
              </motion.div>
            )}
            {!isEmptyQuestion && (
              <motion.div
                key="question"
                style={{ color: fontColor }}
                initial={shouldReduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0 }}
                transition={{
                  duration:
                    isDesignPreview || shouldReduceMotion ? 0 : DURATION.quick,
                  ease: EASE.smoothOut,
                }}
                className="min-h-fit"
              >
                {isDesignPreview ? (
                  <span>{currentQuestion}</span>
                ) : (
                  <TypingEffect text={currentQuestion} />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
      <AnimatePresence mode="wait">
        {shouldShowAnswerInput && (
          <motion.div
            key={currentField.id}
            className={
              isRepeatableGroup
                ? "w-full max-lg:pb-10"
                : isVideoField
                  ? "video-field-wrapper w-full max-lg:mt-auto max-lg:pb-20"
                  : isPhotoField
                    ? "photo-field-wrapper w-full max-lg:mt-auto max-lg:pb-20"
                    : "w-full max-lg:mt-auto max-lg:pb-20"
            }
            variants={{
              hidden: {
                opacity: shouldReduceMotion ? 1 : 0,
                translateY: shouldReduceMotion ? 0 : -DISTANCE.base,
              },
              visible: { opacity: 1, translateY: 0 },
            }}
            initial={shouldReduceMotion ? false : "hidden"}
            animate="visible"
            transition={{
              duration:
                isDesignPreview || shouldReduceMotion ? 0 : DURATION.fast,
              ease: EASE.smoothOut,
            }}
          >
            <DynamicAnswerInput
              fieldConfiguration={currentField.fieldConfiguration}
              currentField={currentField}
              submitAnswer={handleSubmitAnswer}
              currentQuestion={currentQuestion}
            />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {pendingAnswer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            <Loader2 className="size-4 animate-spin" />
            {t("ask.sendingAnswer")}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
