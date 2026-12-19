"use client";

import { cn } from "@/lib/utils";
import { type ReactNode, useEffect, useRef, useState } from "react";

type Props = {
  isLoading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
};

const REVEAL_FALLBACK_MS = 400;

/**
 * transitions.dev "skeleton loader and reveal" recipe (`.t-skel*` in
 * transitions.css). Keeps the skeleton in the same grid slot while it
 * fades/blurs out and the loaded content fades/blurs in.
 */
export function SkeletonSwap({
  isLoading,
  skeleton,
  children,
  className,
}: Props) {
  const skeletonRef = useRef<ReactNode>(skeleton);
  if (isLoading) {
    skeletonRef.current = skeleton;
  }

  const [showSkeleton, setShowSkeleton] = useState(isLoading);
  const [isRevealed, setIsRevealed] = useState(!isLoading);

  useEffect(() => {
    if (isLoading) {
      setShowSkeleton(true);
      setIsRevealed(false);
      return;
    }

    if (!showSkeleton) {
      setIsRevealed(true);
      return;
    }

    const revealMs =
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--reveal-dur",
        ),
      ) || REVEAL_FALLBACK_MS;

    const raf = window.requestAnimationFrame(() => setIsRevealed(true));
    const timer = window.setTimeout(() => setShowSkeleton(false), revealMs);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [isLoading, showSkeleton]);

  const showSkeletonLayer = isLoading || showSkeleton;
  const revealed = !isLoading && isRevealed;

  return (
    <div
      className={cn("t-skel", revealed && "is-revealed", className)}
      aria-busy={isLoading}
    >
      {showSkeletonLayer && (
        <div className="t-skel-skeleton" aria-hidden={!isLoading}>
          {skeletonRef.current}
        </div>
      )}
      {!isLoading && <div className="t-skel-content">{children}</div>}
    </div>
  );
}
