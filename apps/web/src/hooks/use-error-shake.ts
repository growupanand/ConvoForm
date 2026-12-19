"use client";

import { useEffect, useRef } from "react";

const SHAKE_DURATION_FALLBACK_MS = 300;

/**
 * Replays the transitions.dev error-state shake on the referenced element
 * whenever the error remains present across a new submit attempt.
 */
export function useErrorShake<T extends HTMLElement>(
  errorMessage: string | undefined,
  attemptKey: number,
) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!errorMessage) return;
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    el.classList.remove("is-shaking");
    void el.offsetWidth;
    el.classList.add("is-shaking");

    const timer = window.setTimeout(
      () => el.classList.remove("is-shaking"),
      SHAKE_DURATION_FALLBACK_MS,
    );
    return () => {
      window.clearTimeout(timer);
      el.classList.remove("is-shaking");
    };
  }, [errorMessage, attemptKey]);

  return ref;
}
