"use client";

import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
interface TypingEffectProps {
  text: string;
  typingSpeed?: number;
}

/**
 * Split by grapheme, not UTF-16 code unit. Devanagari conjuncts and matras are
 * multiple code points and would visibly break if typed one unit at a time.
 */
function segmentGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, {
      granularity: "grapheme",
    });
    return Array.from(segmenter.segment(text), (segment) => segment.segment);
  }

  return Array.from(text);
}

export function TypingEffect({ text, typingSpeed = 15 }: TypingEffectProps) {
  const graphemes = useMemo(() => segmentGraphemes(text), [text]);
  const [displayedText, setDisplayedText] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);

  const isTyping = displayedText !== text || currentIndex === 0;

  useEffect(() => {
    if (text === "") {
      setDisplayedText("");
      setCurrentIndex(0);
      return;
    }

    // A completely new text (not a longer prefix of the current one) restarts
    // the effect. Streaming updates keep the prefix and append one grapheme.
    if (displayedText !== "" && !text.startsWith(displayedText)) {
      setDisplayedText("");
      setCurrentIndex(0);
      return;
    }

    if (currentIndex >= graphemes.length) {
      return;
    }

    const timer = setTimeout(() => {
      setDisplayedText(graphemes.slice(0, currentIndex + 1).join(""));
      setCurrentIndex((prevIndex) => prevIndex + 1);
    }, typingSpeed);

    return () => {
      clearTimeout(timer);
    };
  }, [currentIndex, text, typingSpeed, displayedText, graphemes]);

  return (
    <span className="inline">
      {displayedText}
      {isTyping && <TypingCursor />}
    </span>
  );
}

export function TypingCursor() {
  return (
    <motion.span
      layoutId="typing-cursor"
      className="inline text-[var(--cf-accent,hsl(var(--muted-foreground)))] font-extrabold animate-ping"
    >
      {" |"}
    </motion.span>
  );
}
