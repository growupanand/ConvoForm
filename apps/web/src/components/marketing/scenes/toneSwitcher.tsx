"use client";

import { cn } from "@/lib/utils";
import { useState } from "react";
import { Bubble } from "../ui";

const tones = [
  { name: "Default", line: "What is your full name?" },
  { name: "Friendly", line: "Hey! What's your name?" },
  { name: "Professional", line: "Could you please share your full name?" },
  { name: "Concise", line: "Your full name?" },
  { name: "Playful", line: "What should we call you? Let's get started!" },
  {
    name: "Empathetic",
    line: "Whenever you're ready, what's your full name?",
  },
] as const;

export function ToneSwitcher() {
  const [active, setActive] = useState(1);
  const tone = tones[active] ?? tones[0];

  return (
    <div className="rounded-3xl bg-marketing-paper p-6 text-marketing-ink sm:p-9">
      <fieldset>
        <legend className="font-body text-sm text-marketing-text">
          Pick a tone
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {tones.map((item, index) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={index === active}
              onClick={() => setActive(index)}
              className={cn(
                "min-h-11 rounded-full px-4 font-body font-medium transition-colors duration-150",
                index === active
                  ? "bg-marketing-ink text-white"
                  : "bg-marketing-mist hover:bg-marketing-blue-100",
              )}
            >
              {item.name}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-8 min-h-[5.5rem]" aria-live="polite">
        <Bubble
          key={tone.name}
          voice="form"
          className="px-6 py-4 text-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-3 motion-safe:duration-300 sm:text-xl"
        >
          {tone.line}
        </Bubble>
      </div>
      <p className="font-body text-sm text-marketing-text">
        Same field, same saved value. A custom tone takes up to 100 characters.
      </p>
    </div>
  );
}
