"use client";

import { DISTANCE, DURATION, EASE } from "@/lib/motion";
import { motion, useReducedMotion } from "motion/react";

import { ProgressSteps } from "./ProgressSteps";
import { StatusCards } from "./StatusCards";
import type { GenerationStep } from "./types";

interface GeneratingStepProps {
  currentStep: GenerationStep;
  progress: number;
}

export function GeneratingStep({ currentStep, progress }: GeneratingStepProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      key="progress"
      initial={shouldReduceMotion ? false : { opacity: 0, y: DISTANCE.base }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? undefined : { opacity: 0, y: -DISTANCE.base }}
      transition={{
        duration: shouldReduceMotion ? 0 : DURATION.fast,
        ease: EASE.smoothOut,
      }}
      className="space-y-6"
    >
      <ProgressSteps currentStep={currentStep} progress={progress} />
      <StatusCards currentStep={currentStep} />
    </motion.div>
  );
}
