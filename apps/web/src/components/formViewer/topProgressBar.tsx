"use client";

import { DISTANCE, DURATION, EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Button } from "@convoform/ui";
import { Progress } from "@convoform/ui";
import { RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { ConfirmAction } from "../common/confirmAction";
import { useFormContext } from "./formContext";
import {
  getAccentProgressIndicatorClass,
  getButtonChromeClasses,
} from "./formDesignStyles";

export function TopProgressBar({
  totalProgressPercentage,
  onReset,
}: { totalProgressPercentage: number; onReset: () => void }) {
  const { t, currentFormDesign } = useFormContext();
  const shouldReduceMotion = useReducedMotion();
  const accentIndicatorClass = getAccentProgressIndicatorClass(
    currentFormDesign.theme,
  );

  return (
    <div className="w-full py-4 pe-3">
      <div className="flex items-center gap-6 pe-28">
        <ConfirmAction
          onConfirm={onReset}
          title={t("progress.confirmTitle")}
          description={t("progress.confirmDescription")}
          confirmText={t("progress.confirmReset")}
          cancelText={t("common.cancel")}
        >
          <motion.span layoutId="start-conversation">
            <Button
              variant="ghost"
              size="sm"
              className={cn(...getButtonChromeClasses(currentFormDesign.theme))}
            >
              <RotateCcw className="size-4 me-2" />
              {t("progress.startOver")}
            </Button>
          </motion.span>
        </ConfirmAction>
        <motion.div
          initial={
            shouldReduceMotion ? false : { opacity: 0, y: -DISTANCE.base }
          }
          animate={{ opacity: 1, y: 0 }}
          exit={
            shouldReduceMotion
              ? undefined
              : {
                  opacity: 0,
                  transition: {
                    duration: DURATION.quick,
                    ease: EASE.smoothOut,
                  },
                }
          }
          transition={{
            duration: shouldReduceMotion ? 0 : DURATION.fast,
            delay: shouldReduceMotion ? 0 : DURATION.micro,
            ease: EASE.smoothOut,
          }}
          className="w-full"
        >
          <Progress
            value={totalProgressPercentage}
            className="w-full h-1.5"
            indicatorClassName={accentIndicatorClass}
          />
        </motion.div>
      </div>
    </div>
  );
}
