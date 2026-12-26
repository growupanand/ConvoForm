"use client";

import { type RefObject, useCallback, useEffect, useState } from "react";

export const prefersStatic = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.static === "1";

/** True while the element is on screen. */
export function useOnScreen(
  ref: RefObject<HTMLElement | null>,
  threshold = 0.25,
) {
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(entry?.isIntersecting ?? false),
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, threshold]);

  return onScreen;
}

/**
 * Steps a scene through `durations` (milliseconds per step) while it is on
 * screen. The server renders the finished scene, so it stays complete without
 * JavaScript, with `?static=1`, and with reduced motion. A `loop` scene starts
 * again after its last step and must show a pause button.
 */
export function useSequence(
  ref: RefObject<HTMLElement | null>,
  durations: readonly number[],
  { loop = false }: { loop?: boolean } = {},
) {
  const last = durations.length;
  const [step, setStep] = useState(last);
  const [phase, setPhase] = useState<"idle" | "playing" | "paused" | "done">(
    "idle",
  );
  const [canPlay, setCanPlay] = useState(false);
  const onScreen = useOnScreen(ref);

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
    if (prefersStatic()) setPhase("done");
    else setCanPlay(true);
  }, []);

  useEffect(() => {
    if (canPlay && onScreen && phase === "idle") play();
  }, [canPlay, onScreen, phase, play]);

  useEffect(() => {
    if (phase !== "playing" || !onScreen) return;
    if (step >= last) {
      if (loop) setStep(0);
      else setPhase("done");
      return;
    }

    const timer = setTimeout(
      () => setStep((current) => current + 1),
      durations[step],
    );
    return () => clearTimeout(timer);
  }, [durations, last, loop, onScreen, phase, step]);

  return { step, phase, canPlay, toggle, play };
}

/**
 * Walks through `count` options by itself until the visitor picks one. Hovering
 * or focusing the scene holds it still.
 */
export function useRotation(
  ref: RefObject<HTMLElement | null>,
  count: number,
  ms: number,
) {
  const [index, setIndex] = useState(0);
  const [auto, setAuto] = useState(false);
  const [held, setHeld] = useState(false);
  const onScreen = useOnScreen(ref);

  useEffect(() => {
    if (!prefersStatic()) setAuto(true);
  }, []);

  const running = auto && !held && onScreen;

  // `index` restarts the clock each time an option changes.
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(
      () => setIndex((current) => (current + 1) % count),
      ms,
    );
    return () => clearTimeout(timer);
  }, [count, index, ms, running]);

  return {
    index,
    /** A choice made by hand ends the tour. */
    select: (next: number) => {
      setIndex(next);
      setAuto(false);
    },
    auto,
    running,
    toggleAuto: () => setAuto((current) => !current),
    holdProps: {
      onPointerEnter: () => setHeld(true),
      onPointerLeave: () => setHeld(false),
      onFocus: () => setHeld(true),
      onBlur: () => setHeld(false),
    },
  };
}
