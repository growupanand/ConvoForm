"use client";

import type { RatingInputConfigSchema } from "@convoform/db/src/schema";
import { Button } from "@convoform/ui";
import { Heart, Star, ThumbsUp } from "lucide-react";
import { motion } from "motion/react";
import { cloneElement, useState } from "react";
import { useFormContext } from "../formContext";
import type { InputProps } from "./";

type Props = InputProps & {
  inputConfiguration: RatingInputConfigSchema;
};

export function RatingInput({
  inputConfiguration,
  submitAnswer,
  currentField,
}: Readonly<Props>) {
  const { t, resolveField } = useFormContext();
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
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{
                type: "spring",
                bounce: 0.5,
                delay: index * 0.1,
              }}
              className="relative focus:outline-none"
              onClick={() => handleRatingSelect(index + 1)}
              onMouseEnter={() => setHoveredRating(index + 1)}
              aria-label={t("ask.rating.aria", {
                value: index + 1,
                max: maxRating,
              })}
            >
              {cloneElement(getIcon(), {
                className: `
               transition-colors duration-200
               ${
                 (hoveredRating !== null && index < hoveredRating) ||
                 (hoveredRating === null && rating !== null && index < rating)
                   ? "fill-yellow-400 text-yellow-400"
                   : "text-gray-300"
               }
             `,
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
            className="w-full mt-4"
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
