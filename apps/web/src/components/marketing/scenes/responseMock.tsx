"use client";

import "../scenes.css";
import {
  Companion,
  type CompanionMood,
} from "@/components/common/companion/companion";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { logTried } from "../visitLog";

// The app page brings its own dialogs and data code with it, so it is only
// downloaded when the visitor gets close.
const SampleResponse = dynamic(
  () => import("./sampleResponse").then((mod) => mod.SampleResponse),
  { ssr: false },
);

const parts: ReadonlyArray<{
  id: string;
  name: string;
  text: string;
  mood?: CompanionMood;
}> = [
  {
    id: "journey",
    name: "Journey",
    text: "When they started, how far they got and when they finished.",
  },
  {
    id: "summary",
    name: "Summary",
    text: "Two sentences on who this is and what they want, plus anything they asked you.",
    mood: "happy",
  },
  {
    id: "answers",
    name: "Collected information",
    text: "One clean value for every field, ready to copy or export.",
  },
  {
    id: "chat",
    name: "Whole chat",
    text: "Every word, so you can check what they really said.",
    mood: "talking",
  },
  {
    id: "tracking",
    name: "Tracking data",
    text: "Which campaign, page and person sent them to your form.",
  },
];

/** The app's response page as a window the visitor can scroll. */
export function ResponseMock() {
  const scroller = useRef<HTMLDivElement>(null);
  // Until this moment the box is still moving to a part that was picked.
  const settlesAt = useRef(0);
  const [near, setNear] = useState(false);
  const [active, setActive] = useState("summary");
  const [picked, setPicked] = useState<string | null>(null);
  const current = parts.find((part) => part.id === active) ?? parts[0];

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const goTo = (id: string) => {
    logTried("A response");
    setActive(id);
    setPicked(id);
    settlesAt.current = performance.now() + 900;
    const box = scroller.current;
    const target = box?.querySelector<HTMLElement>(`[data-part="${id}"]`);
    if (!box || !target) return;
    const bar = box.querySelector<HTMLElement>(".sticky");
    const top =
      target.getBoundingClientRect().top -
      box.getBoundingClientRect().top +
      box.scrollTop;
    box.scrollTo({
      top: Math.max(0, top - (bar?.getBoundingClientRect().height ?? 0) - 20),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  // Scrolling by hand names the part that is being read.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const onScroll = () => {
      if (performance.now() < settlesAt.current) return;
      setPicked(null);
      const frame = box.getBoundingClientRect();
      const barEnds = frame.top + 100;
      const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
      const line = atEnd ? frame.bottom : frame.top + frame.height * 0.45;
      let reading: string | undefined;
      let best = Number.NEGATIVE_INFINITY;
      for (const part of box.querySelectorAll<HTMLElement>("[data-part]")) {
        const { top, bottom } = part.getBoundingClientRect();
        // The chat starts level with the summary; the summary is read first.
        if (bottom < barEnds || top > line || top < best + 24) continue;
        best = top;
        reading = part.dataset.part;
      }
      if (reading) setActive(reading);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => box.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-10">
        <div className="flex min-h-[3rem] items-center gap-3.5">
          <Companion onDark size={42} mood={current?.mood} />
          <p
            key={active}
            className="mk-pop max-w-[44ch] font-body text-[0.9375rem] leading-[1.5] text-white/80"
          >
            {current?.text}
          </p>
        </div>
        <ul className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {parts.map((part) => (
            <li key={part.id} className="shrink-0">
              <button
                type="button"
                aria-pressed={part.id === active}
                onClick={() => goTo(part.id)}
                className={cn(
                  "min-h-11 rounded-lg border px-3.5 font-body text-[0.9375rem] transition-colors duration-150",
                  part.id === active
                    ? "border-white/60 font-medium text-white"
                    : "border-white/15 text-white/65 hover:text-white",
                )}
              >
                {part.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <figure className="mt-6 min-w-0">
        <div className="overflow-hidden rounded-xl bg-card">
          <div
            ref={scroller}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region needs to be reachable by keyboard
            tabIndex={0}
            role="region"
            aria-label="Sample response, scrollable"
            className="h-[36rem] overflow-y-auto overscroll-auto lg:h-[42rem]"
          >
            <div
              data-picked={picked ?? undefined}
              className={cn(
                "font-sans text-card-foreground",
                // The page is made for a wide window, so it is shown a little
                // smaller here. Phones keep the bar and stack the columns.
                "[zoom:0.86] lg:[zoom:0.76] xl:[zoom:0.9]",
              )}
            >
              {near ? <SampleResponse /> : null}
              <noscript>
                <p className="p-6">
                  Turn on JavaScript to open the sample response.
                </p>
              </noscript>
            </div>
          </div>
        </div>
        <figcaption className="mt-3 font-body text-[0.8125rem] text-white/65">
          The response page from the app, with sample data. Scroll inside it, or
          pick a part.
        </figcaption>
      </figure>
    </div>
  );
}
