"use client";

import { ShimmerText } from "@/components/common/shimmerText";
import { SuccessCheck } from "@/components/common/successCheck";
import { DISTANCE, DURATION, EASE, SCALE } from "@/lib/motion";
import { Button, Card, CardContent } from "@convoform/ui";
import { AlertCircle, Loader2, Wand2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { GenerationStep } from "./types";

type StatusCardsProps = {
  currentStep: GenerationStep;
  error?: string;
  onRetry?: () => void;
  onClose?: () => void;
};

export function StatusCards({
  currentStep,
  error,
  onRetry,
  onClose,
}: StatusCardsProps) {
  const shouldReduceMotion = useReducedMotion();

  // Processing status
  if (
    currentStep === "generating-fields" ||
    currentStep === "generating-metadata" ||
    currentStep === "saving-form"
  ) {
    const processingMessage =
      currentStep === "generating-fields"
        ? "Creating form fields based on your description..."
        : currentStep === "generating-metadata"
          ? "Generating form title, description and messages..."
          : "Saving your new form...";

    return (
      <Card className="border-brand-200 bg-brand-50">
        <CardContent className="pt-4">
          <div className="flex items-center gap-2 text-brand-700">
            <Wand2 className="w-4 h-4" />
            <ShimmerText
              text={processingMessage}
              className="text-sm font-medium"
            />
          </div>
        </CardContent>
      </Card>
    );
  }

  // Success status
  if (currentStep === "completed") {
    return (
      <motion.div
        initial={
          shouldReduceMotion ? false : { opacity: 0, scale: SCALE.large }
        }
        animate={{ opacity: 1, scale: 1 }}
        exit={
          shouldReduceMotion ? undefined : { opacity: 0, scale: SCALE.large }
        }
        transition={{
          duration: shouldReduceMotion ? 0 : DURATION.fast,
          ease: EASE.smoothOut,
        }}
        className="text-center py-8"
      >
        <SuccessCheck className="mx-auto mb-4 size-16 rounded-full bg-green-100 p-3.5 text-green-600" />
        <h3 className="text-lg font-semibold text-green-700 mb-2">
          Form Generated Successfully!
        </h3>
        <p className="text-sm text-muted-foreground mb-4">
          Your AI-generated form is ready. Redirecting you to edit it...
        </p>
        <div className="flex items-center justify-center">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          <span className="text-sm text-muted-foreground">
            Opening form editor...
          </span>
        </div>
      </motion.div>
    );
  }

  // Error status
  if (currentStep === "error" && error) {
    return (
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: DISTANCE.base }}
        animate={{ opacity: 1, y: 0 }}
        exit={
          shouldReduceMotion ? undefined : { opacity: 0, y: -DISTANCE.base }
        }
        transition={{
          duration: shouldReduceMotion ? 0 : DURATION.fast,
          ease: EASE.smoothOut,
        }}
        className="space-y-4"
      >
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-red-800">
                  Generation Failed
                </h3>
                <p className="text-sm text-red-700">{error}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <div className="flex gap-2">
          {onRetry && (
            <Button variant="outline" onClick={onRetry} className="flex-1">
              Try Again
            </Button>
          )}
          {onClose && (
            <Button variant="secondary" onClick={onClose} className="flex-1">
              Cancel
            </Button>
          )}
        </div>
      </motion.div>
    );
  }

  return null;
}
