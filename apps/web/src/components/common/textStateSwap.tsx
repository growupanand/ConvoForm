"use client";

import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";

type Phase = "idle" | "exit" | "enter-start";

type Props = {
  text: string;
  className?: string;
  /** Skip the swap motion (e.g. design preview). */
  instant?: boolean;
};

const TEXT_SWAP_FALLBACK_DURATION_MS = 150;

/**
 * transitions.dev "text states swap" recipe (`.t-text-swap` in transitions.css).
 * Runs the three-phase exit -> swap -> enter sequence when `text` changes.
 */
export function TextStateSwap({ text, className, instant = false }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [displayedText, setDisplayedText] = useState(text);
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    if (text === displayedText) {
      setPhase((current) => (current === "exit" ? "idle" : current));
      return;
    }

    const prefersReducedMotion =
      instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setDisplayedText(text);
      setPhase("idle");
      return;
    }

    setPhase("exit");

    const duration =
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--text-swap-dur",
        ),
      ) || TEXT_SWAP_FALLBACK_DURATION_MS;

    const timer = window.setTimeout(() => {
      setDisplayedText(text);
      setPhase("enter-start");
    }, duration);

    return () => window.clearTimeout(timer);
  }, [text, displayedText, instant]);

  useEffect(() => {
    if (phase !== "enter-start") return;

    const el = ref.current;
    if (!el) return;

    // Force a reflow while `.is-enter-start` applies, then release it so the
    // new text transitions back to rest.
    void el.offsetHeight;
    const raf = window.requestAnimationFrame(() => setPhase("idle"));
    return () => window.cancelAnimationFrame(raf);
  }, [phase]);

  return (
    <span
      ref={ref}
      className={cn(
        "t-text-swap",
        phase === "exit" && "is-exit",
        phase === "enter-start" && "is-enter-start",
        className,
      )}
    >
      {displayedText}
    </span>
  );
}
