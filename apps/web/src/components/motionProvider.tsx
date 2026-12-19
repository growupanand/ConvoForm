"use client";

import { MotionConfig } from "motion/react";

/**
 * Makes every Motion tree honour the OS `prefers-reduced-motion` setting:
 * transforms and layout animations drop, opacity and colour fades stay
 * because they aid comprehension.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
