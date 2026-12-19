"use client";

import { DURATION, EASE, SCALE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { RatingInputConfigSchema } from "@convoform/db/src/schema";
import { Button } from "@convoform/ui";
import { Heart, Star, ThumbsUp } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cloneElement, useState } from "react";
import { useFormContext } from "../formContext";
import {
  getAccentFocusClass,
  getAccentRatingClasses,
  getPrimaryButtonClasses,
} from "../formDesignStyles";
import type { InputProps } from "./";

type Props = InputProps & {
  inputConfiguration: RatingInputConfigSchema;
};

export function RatingInput({
  inputConfiguration,
  submitAnswer,
  currentField,
}: Readonly<Props>) {
  const { t, resolveField, currentFormDesign } = useFormContext();
  const shouldReduceMotion = useReducedMotion();
  const theme = currentFormDesign.theme;
  const accentFocusClass = getAccentFocusClass(theme);
  const [rating, setRating] = useState<number | null>(null);
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);

  const resolvedField = currentField ? resolveField(currentField) : undefined;
  const maxRating = inputConfiguration.maxRating || 5;
  const lowLabel = resolvedField?.lowLabel || t("ask.rating.low");
  const highLabel = resolvedField?.highLabel || t("ask.rating.high");

  const handleRatingSelect = (value: number) => {
    setRating(value);

    if (!inputConfiguration.requireConfirmation) {
      submitAnswer(value.toString());
    }
  };

  const handleSubmit = () => {
    if (rating !== null) {
      submitAnswer(rating.toString());
    }
  };

  const getIcon = () => {
    switch (inputConfiguration.iconType) {
      case "HEART":
        return <Heart size={40} />;
      case "THUMB_UP":
        return <ThumbsUp size={40} />;
      // biome-ignore lint/complexity/noUselessSwitchCase: <explanation>
      case "STAR":
      default:
        return <Star size={40} />;
    }
  };

  return (
    <div className="w-full">
      <div className="flex flex-col items-center justify-center gap-4">
        <div
          className="flex items-center justify-center gap-2 mb-2"
          onMouseLeave={() => setHoveredRating(null)}
        >
          {Array.from({ length: maxRating }, (_, index) => (
            <motion.button
              // biome-ignore lint/suspicious/noArrayIndexKey: <explanation>
              key={index}
              type="button"
              initial={
                shouldReduceMotion ? false : { scale: SCALE.large, opacity: 0 }
              }
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                duration: DURATION.fast,
                ease: EASE.bounce,
                delay: Math.min(index, 3) * DURATION.stagger,
              }}
              className={cn(
                "relative focus:outline-hidden",
                accentFocusClass,
                accentFocusClass &&
                  "focus-visible:outline-hidden focus-visible:ring-2",
              )}
              onClick={() => handleRatingSelect(index + 1)}
              onMouseEnter={() => setHoveredRating(index + 1)}
              aria-label={t("ask.rating.aria", {
                value: index + 1,
                max: maxRating,
              })}
            >
              {cloneElement(getIcon(), {
                className: cn(
                  "transition-colors duration-200",
                  getAccentRatingClasses(
                    theme,
                    (hoveredRating !== null && index < hoveredRating) ||
                      (hoveredRating === null &&
                        rating !== null &&
                        index < rating),
                  ),
                ),
              })}
            </motion.button>
          ))}
        </div>

        <div className="flex justify-between w-full px-2 text-sm text-gray-500">
          <span>{lowLabel}</span>
          <span>{highLabel}</span>
        </div>

        {inputConfiguration.requireConfirmation && (
          <Button
            className={cn("w-full mt-4", ...getPrimaryButtonClasses(theme))}
            onClick={handleSubmit}
            disabled={rating === null}
          >
            {t("ask.rating.confirm")}
          </Button>
        )}
      </div>
    </div>
  );
}
