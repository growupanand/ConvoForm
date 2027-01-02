import Image from "next/image";

import { DISTANCE, DURATION, EASE, SCALE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Button } from "@convoform/ui";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { BrandLogo } from "../common/brandLogo";
import { SuccessCheck } from "../common/successCheck";
import { useFormContext } from "./formContext";
import { getPrimaryButtonClasses } from "./formDesignStyles";

type Props = {
  endScreenMessage: string;
  endScreenCTAUrl?: string;
  endScreenCTALabel?: string;
  fontColor?: string;
};

export const EndScreen = (props: Props) => {
  const { t, currentFormDesign } = useFormContext();
  const shouldReduceMotion = useReducedMotion();
  const { fontColor } = props;
  const message = props.endScreenMessage;
  const ctaButtonLabel = props.endScreenCTALabel || t("common.closeWindow");
  // Forms saved before links were checked can hold another scheme.
  const showCTAButton = /^https?:\/\//i.test(
    props.endScreenCTAUrl?.trim() ?? "",
  );
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center">
      <div>
        <motion.div
          initial={
            shouldReduceMotion ? false : { opacity: 0, y: -DISTANCE.base }
          }
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: shouldReduceMotion ? 0 : DURATION.verySlow,
            delay: shouldReduceMotion ? 0 : DURATION.micro,
            ease: EASE.smoothOut,
          }}
        >
          <div className="mb-6 flex justify-center">
            <SuccessCheck className="size-16 rounded-full border-2 border-current p-3.5 text-[var(--cf-accent,hsl(var(--primary)))]" />
          </div>
          <h1
            style={{ color: fontColor }}
            className="whitespace-break-spaces break-words text-center font-extrabold text-4xl   transition-colors duration-500"
          >
            {message}
          </h1>
        </motion.div>

        {showCTAButton ? (
          <motion.div
            initial={
              shouldReduceMotion ? false : { scale: SCALE.large, opacity: 0 }
            }
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              duration: shouldReduceMotion ? 0 : DURATION.fast,
              ease: EASE.smoothOut,
              delay: shouldReduceMotion ? 0 : DURATION.micro * 2,
            }}
          >
            <div className="flex items-center justify-center mt-10">
              <Button
                size="lg"
                className={cn(
                  "whitespace-break-spaces rounded-full  font-medium transition-all hover:scale-110 active:scale-100 text-xl h-auto py-2 gap-2",
                  ...getPrimaryButtonClasses(currentFormDesign.theme),
                )}
              >
                <Link
                  // biome-ignore lint/style/noNonNullAssertion: <explanation>
                  href={props.endScreenCTAUrl!}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  aria-label={t("common.formCompletedAria")}
                >
                  {ctaButtonLabel}
                </Link>
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={
              shouldReduceMotion ? false : { opacity: 0, y: -DISTANCE.base }
            }
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: shouldReduceMotion ? 0 : DURATION.verySlow,
              delay: shouldReduceMotion ? 0 : DURATION.micro * 2,
              ease: EASE.smoothOut,
            }}
          >
            <p className="text-muted-foreground text-center text-lg mt-6">
              {t("common.youCanCloseWindow")}
            </p>
          </motion.div>
        )}
      </div>
      <div className="relative mt-10 h-[200px] w-full">
        <Image
          src="/images/GroovySittingDoodle.svg"
          alt={t("common.thankYouImageAlt")}
          fill
        />
      </div>
      <div className="mt-2 flex items-center rounded-full bg-white/90 px-2.5 py-1">
        <p className="mr-2 text-sm text-marketing-muted">
          {t("common.poweredBy")}
        </p>
        <BrandLogo variant="lockup" size={16} href="/" className="min-h-0" />
      </div>
    </div>
  );
};
