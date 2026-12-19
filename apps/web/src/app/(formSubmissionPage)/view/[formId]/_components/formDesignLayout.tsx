"use client";

import Spinner from "@/components/common/spinner";
import { useFormContext } from "@/components/formViewer/formContext";
import { useFormDesign } from "@/components/formViewer/formDesignContext";
import { getFormDesignCssVariables } from "@/components/formViewer/formDesignStyles";
import { DURATION, EASE } from "@/lib/motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

type Props = {
  children: React.ReactNode;
};

export function FormDesignLayout({ children }: Readonly<Props>) {
  const { currentSection, language, dir, t } = useFormContext();
  const shouldReduceMotion = useReducedMotion();
  const { getCurrentSectionFormDesign, isLoadingFormDesign } = useFormDesign();

  const currentFormDesign = getCurrentSectionFormDesign(currentSection);
  const pageBackgroundColor = currentFormDesign.backgroundColor;
  const designVariables = getFormDesignCssVariables(currentFormDesign.theme);

  return (
    <div
      lang={language}
      dir={dir}
      style={{ background: pageBackgroundColor, ...designVariables }}
      className="absolute inset-0  transition-colors duration-500"
    >
      <AnimatePresence mode="wait">
        {isLoadingFormDesign ? (
          <motion.div
            key="loading"
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={{
              duration: shouldReduceMotion ? 0 : DURATION.slow,
              ease: EASE.smoothOut,
            }}
            layout={isLoadingFormDesign}
            className="w-full h-full flex items-center justify-center"
          >
            <LoadingForm label={t("common.initializingForm")} />
          </motion.div>
        ) : (
          children
        )}
      </AnimatePresence>
    </div>
  );
}

const LoadingForm = ({ label }: { label: string }) => (
  <Spinner label={label} labelClassName="text-lg font-medium" />
);
