"use client";

import { type RefObject, useCallback, useEffect, useState } from "react";

/**
 * Steps a scene through `durations` (milliseconds per step) once it scrolls
 * into view. The server renders the finished scene, so it stays complete
 * without JavaScript, with `?static=1`, and with reduced motion.
 */
export function useSequence(
  ref: RefObject<HTMLElement | null>,
  durations: readonly number[],
) {
  const last = durations.length;
  const [step, setStep] = useState(last);
  const [phase, setPhase] = useState<"idle" | "playing" | "paused" | "done">(
    "idle",
  );
  const [canPlay, setCanPlay] = useState(false);

  const play = useCallback(() => {
    setStep(0);
    setPhase("playing");
  }, []);

  /** Pauses, resumes, or replays a finished run. */
  const toggle = useCallback(() => {
    if (phase === "playing") setPhase("paused");
    else if (phase === "paused") setPhase("playing");
    else play();
  }, [phase, play]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const isStatic =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.static === "1";
    if (isStatic) {
      setPhase("done");
      return;
    }
    setCanPlay(true);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        play();
      },
      { threshold: 0.35 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [play, ref]);

  useEffect(() => {
    if (phase !== "playing") return;
    if (step >= last) {
      setPhase("done");
      return;
    }

    const timer = setTimeout(
      () => setStep((current) => current + 1),
      durations[step],
    );
    return () => clearTimeout(timer);
  }, [durations, last, phase, step]);

  return { step, phase, canPlay, toggle };
}
