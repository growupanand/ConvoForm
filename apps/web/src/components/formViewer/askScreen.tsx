import type { ExtraStreamData } from "@convoform/db/src/schema";
import type { UseConvoFormReturnType } from "@convoform/react";
import { Badge } from "@convoform/ui";
import { Loader2 } from "lucide-react";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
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
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={currentField?.id}
          initial={{ opacity: 0, translateY: 20 }}
          animate={{ opacity: 1, translateY: 0 }}
          exit={{ opacity: 0, translateY: -20 }}
          transition={{
            duration: isDesignPreview ? 0 : 0.75,
            ease: "easeInOut",
          }}
          className="text-subtle-foreground font-medium max-lg:mt-10 text-xl text-left flex items-center gap-2"
        >
          {displayField?.fieldName}
          {isRepeatableGroup && (
            <Badge
              variant="secondary"
              className="uppercase tracking-wider text-[11px]"
            >
              {t("ask.quickEntry")}
            </Badge>
          )}
        </motion.div>
      </AnimatePresence>
      {!isRepeatableGroup && (
        <div className="mb-10 w-full whitespace-pre-line text-left leading-6 text-2xl lg:text-justify lg:leading-7 transition-colors duration-500">
          <AnimatePresence mode="wait">
            {isEmptyQuestion && !isDesignPreview && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.25 }}
              >
                <TypingCursor />
              </motion.div>
            )}
            {!isEmptyQuestion && (
              <motion.div
                style={{ color: fontColor }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: isDesignPreview ? 0 : 0.25 }}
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
              hidden: { opacity: 0, translateY: -20 },
              visible: { opacity: 1, translateY: 0 },
            }}
            initial="hidden"
            animate="visible"
            transition={{ duration: isDesignPreview ? 0 : 0.25 }}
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
