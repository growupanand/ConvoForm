"use client";

import { cn } from "@/lib/utils";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

type Props = {
  value: string;
  className?: string;
};

type RenderState = { from: string | null; to: string };

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function buildDigits(from: string | null, to: string): ReactNode[] {
  let same = 0;
  if (from !== null) {
    while (same < from.length && same < to.length && from[same] === to[same]) {
      same++;
    }
  }

  const nodes: ReactNode[] = [];
  let plainText = "";

  const flushPlain = (key: string) => {
    if (!plainText) return;
    nodes.push(
      // Each part is a flex item, which would drop its outer spaces.
      <span className="t-digit whitespace-pre" data-same="" key={key}>
        {plainText}
      </span>,
    );
    plainText = "";
  };

  let position = 0;
  for (const char of to) {
    const isPlain = from === null || position < same || !/\d/.test(char);
    if (isPlain) {
      plainText += char;
      position++;
      continue;
    }

    flushPlain(`plain-${position}`);

    const fromEnd = to.length - 1 - position;
    const oldChar = from
      ? from[from.length - (to.length - position)]
      : undefined;
    nodes.push(
      <span
        className="t-digit-slot"
        data-stagger={fromEnd === 1 ? "1" : fromEnd === 0 ? "2" : undefined}
        key={`slot-${position}`}
      >
        {oldChar && /\d/.test(oldChar) ? (
          <span className="t-digit-old" aria-hidden="true">
            {oldChar}
          </span>
        ) : null}
        <span className="t-digit">{char}</span>
      </span>,
    );
    position++;
  }

  flushPlain(`plain-${to.length}`);
  return nodes;
}

/**
 * transitions.dev "number pop-in" recipe (`.t-digit-*` in transitions.css).
 * Changed digits flip on a 3D drum; leading unchanged digits stay still.
 */
export function PopInNumber({ value, className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const previousValueRef = useRef(value);
  const [state, setState] = useState<RenderState>({ from: null, to: value });

  useEffect(() => {
    if (value === previousValueRef.current) return;
    const from = previousValueRef.current;
    previousValueRef.current = value;
    setState({ from, to: value });
  }, [value]);

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || state.from === null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("is-animating");
    void el.offsetHeight;
    el.classList.add("is-animating");
  }, [state]);

  return (
    <span ref={ref} className={cn("t-digit-group", className)}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="contents">
        {buildDigits(state.from, state.to)}
      </span>
    </span>
  );
}
