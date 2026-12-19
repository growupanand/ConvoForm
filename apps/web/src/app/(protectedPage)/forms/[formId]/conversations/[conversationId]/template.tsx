"use client";

import { DURATION, EASE } from "@/lib/motion";
import { motion, useReducedMotion } from "motion/react";

export default function Template({ children }: { children: React.ReactNode }) {
  const shouldReduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{
        duration: shouldReduceMotion ? 0 : DURATION.fast,
        ease: EASE.smoothOut,
      }}
    >
      {children}
    </motion.div>
  );
}
