"use client";

import { Button } from "@convoform/ui";
import { motion, stagger, useAnimate, useReducedMotion } from "motion/react";

import { BLUR, DISTANCE, DURATION, EASE, SCALE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import Spinner from "../common/spinner";
import { useFormContext } from "./formContext";
import { getPrimaryButtonClasses } from "./formDesignStyles";

type Props = {
  onCTAClick: () => Promise<void>;
  postCTAClick: () => void;
  title: string;
  message: string;
  CTALabel: string;
  fontColor?: string;
};

export const WelcomeScreen = ({
  onCTAClick,
  postCTAClick,
  title,
  message,
  CTALabel,
  fontColor,
}: Props) => {
  const { currentFormDesign } = useFormContext();
  const shouldReduceMotion = useReducedMotion();
  const [isStartingConversation, setIsStartingConversation] = useState(false);
  const [scope, animate] = useAnimate();

  const handleCTAClick = async () => {
    setIsStartingConversation(true);
    await onCTAClick();
    if (!shouldReduceMotion) {
      await animate(
        scope.current,
        { opacity: 0 },
        { duration: DURATION.fast, ease: EASE.smoothOut },
      );
    }
    postCTAClick();
    setIsStartingConversation(false);
  };

  useEffect(() => {
    if (shouldReduceMotion) return;

    const animationControls = animate(
      ".welcome-screen-text",
      { opacity: 1, y: 0, filter: "blur(0px)" },
      {
        delay: stagger(DURATION.stagger),
        duration: DURATION.verySlow,
        ease: EASE.smoothOut,
      },
    );

    // Cleanup function to handle unmounting
    return () => {
      if (animationControls && typeof animationControls.stop === "function") {
        animationControls.stop();
      }
    };
  }, [animate, shouldReduceMotion]);

  return (
    <div ref={scope} id="welcome-screen" className="absolute inset-0">
      <div
        className={cn(
          "h-full flex flex-col gap-4 items-center justify-center text-center",
          "max-lg:py-20",
        )}
      >
        <motion.span
          className="welcome-screen-text"
          initial={
            shouldReduceMotion
              ? false
              : {
                  opacity: 0,
                  y: DISTANCE.medium,
                  filter: `blur(${BLUR.medium}px)`,
                }
          }
        >
          <h2
            style={{ color: fontColor }}
            className=" whitespace-break-spaces break-words  font-extrabold text-4xl lg:text-5xl transition-colors duration-500"
          >
            {title}
          </h2>
        </motion.span>
        <motion.span
          className="welcome-screen-text"
          initial={
            shouldReduceMotion
              ? false
              : {
                  opacity: 0,
                  y: DISTANCE.medium,
                  filter: `blur(${BLUR.medium}px)`,
                }
          }
        >
          <p
            style={{ color: fontColor }}
            className="welcome-screen-text mb-20 whitespace-break-spaces break-words tracking-tight font-medium text-xl lg:text-2xl transition-colors duration-500"
          >
            {message}
          </p>
        </motion.span>
        <motion.div
          initial={
            shouldReduceMotion ? false : { scale: SCALE.large, opacity: 0 }
          }
          animate={{ scale: 1, opacity: 1 }}
          transition={{
            duration: DURATION.fast,
            ease: EASE.smoothOut,
            delay: DURATION.micro,
          }}
          layoutId="start-conversation"
        >
          <motion.span>
            <Button
              disabled={isStartingConversation}
              size="lg"
              className={cn(
                "whitespace-break-spaces rounded-full  font-medium transition-all hover:scale-110 active:scale-100 text-2xl h-auto py-4 gap-2",
                ...getPrimaryButtonClasses(currentFormDesign.theme),
              )}
              onClick={handleCTAClick}
            >
              {isStartingConversation && (
                <motion.span
                  initial={shouldReduceMotion ? false : { width: 0 }}
                  animate={{ width: "auto" }}
                  transition={{ duration: DURATION.fast }}
                >
                  <Spinner />
                </motion.span>
              )}{" "}
              {CTALabel}
            </Button>
          </motion.span>
        </motion.div>
      </div>
    </div>
  );
};
