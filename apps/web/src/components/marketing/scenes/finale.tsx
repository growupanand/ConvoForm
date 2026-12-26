"use client";

import "../scenes.css";
import { Companion } from "@/components/common/companion/companion";
import { demoPath } from "@/lib/marketingPaths";
import { cn, formatDuration } from "@/lib/utils";
import { Check } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ButtonLink, RegisterButton, Section, SectionTitle } from "../ui";
import { prefersStatic, useOnScreen } from "../useSequence";
import { resetVisitLog, visitLog } from "../visitLog";

const pieceColors = ["#2563eb", "#93c5fd", "#ffffff", "#94a3b8"];

/** Drops a handful of answer bars once. */
function dropBars(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) return () => undefined;
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;

  const bars = Array.from({ length: Math.min(90, width / 9) }, (_, i) => ({
    x: Math.random() * width,
    y: -20 - Math.random() * height * 0.5,
    speed: 110 + Math.random() * 170,
    sway: 10 + Math.random() * 24,
    phase: Math.random() * 6,
    turn: (Math.random() - 0.5) * 4,
    length: 12 + Math.random() * 14,
    color: pieceColors[i % pieceColors.length] ?? "#ffffff",
  }));

  const start = performance.now();
  let frame = 0;
  const draw = (time: number) => {
    const age = (time - start) / 1000;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    if (age > 4.2) return;
    context.globalAlpha = Math.min(1, Math.max(0, 4.2 - age));
    for (const bar of bars) {
      context.save();
      context.translate(
        bar.x + Math.sin(age * 2 + bar.phase) * bar.sway,
        bar.y + bar.speed * age,
      );
      context.rotate(bar.phase + bar.turn * age);
      context.fillStyle = bar.color;
      context.beginPath();
      context.roundRect(-bar.length / 2, -3, bar.length, 6, 3);
      context.fill();
      context.restore();
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

function describeDevice() {
  const agent = navigator.userAgent;
  const device = /iPhone/.test(agent)
    ? "iPhone"
    : /iPad/.test(agent)
      ? "iPad"
      : /Android/.test(agent)
        ? "Android"
        : /Mac/.test(agent)
          ? "Mac"
          : /Windows/.test(agent)
            ? "Windows PC"
            : "Computer";
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox/.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/.test(agent)
        ? "Chrome"
        : /Safari/.test(agent)
          ? "Safari"
          : null;
  return browser ? `${device}, ${browser}` : device;
}

const partOfDay = (hour: number) =>
  hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";

const ROW_MS = 420;

/**
 * The end of the landing page. The visit itself becomes a finished response,
 * measured in the browser, and the visitor gets a small celebration.
 */
export function Finale() {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef<() => void>(() => undefined);
  const reached = useOnScreen(ref, 0.45);
  const tried = useSyncExternalStore(
    visitLog.subscribe,
    visitLog.read,
    visitLog.readOnServer,
  );
  const [visit, setVisit] = useState<{
    time: string;
    sections: string;
    device: string;
    greeting: string;
  } | null>(null);
  const [shown, setShown] = useState(0);
  const [cheers, setCheers] = useState(0);
  const started = useRef(0);
  const seen = useRef(new Set<Element>());

  useEffect(() => {
    started.current = Date.now();
    resetVisitLog();
    const sections = document.querySelectorAll("main > section");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) seen.current.add(entry.target);
      },
      { rootMargin: "-25% 0px" },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const celebrate = useCallback(() => {
    setCheers((count) => count + 1);
    if (!canvasRef.current || prefersStatic()) return;
    stopRef.current();
    stopRef.current = dropBars(canvasRef.current);
  }, []);
  useEffect(() => () => stopRef.current(), []);

  useEffect(() => {
    if (!reached || visit) return;
    const total = document.querySelectorAll("main > section").length;
    setVisit({
      time: formatDuration(Date.now() - started.current, true),
      sections: `${Math.max(1, seen.current.size)} of ${total}`,
      device: describeDevice(),
      greeting: partOfDay(new Date().getHours()),
    });
  }, [reached, visit]);

  const rows = [
    { name: "Time taken", value: visit?.time },
    { name: "Sections read", value: visit?.sections },
    {
      name: "Tried",
      value: visit
        ? tried.length
          ? tried.slice(0, 3).join(", ") +
            (tried.length > 3 ? ` and ${tried.length - 3} more` : "")
          : "Just reading, which counts"
        : undefined,
    },
    { name: "Device", value: visit?.device },
  ];
  const complete = shown > rows.length;

  useEffect(() => {
    if (!visit || shown > rows.length) return;
    const timer = setTimeout(
      () => {
        setShown(shown + 1);
        if (shown === rows.length) celebrate();
      },
      prefersStatic() ? 0 : ROW_MS,
    );
    return () => clearTimeout(timer);
  }, [visit, shown, celebrate, rows.length]);

  return (
    <Section
      tone="night"
      labelledBy="closing-heading"
      className="relative overflow-hidden"
      containerClassName="relative"
    >
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabindex takes no focus */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full"
      />
      <div
        ref={ref}
        className="relative grid items-center gap-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-16"
      >
        <div>
          <button
            type="button"
            onClick={celebrate}
            aria-label="Celebrate again"
            className="rounded-xl p-1"
          >
            <span key={cheers} className={cn("block", cheers > 0 && "mk-hop")}>
              <Companion
                onDark
                size={84}
                mood={complete ? "happy" : visit ? "thinking" : "idle"}
              />
            </span>
          </button>
          <SectionTitle
            id="closing-heading"
            className="mt-7 text-[clamp(2.125rem,4.4vw,3.5rem)] leading-[1.05]"
          >
            You made it to the end. That&apos;s a completed response.
          </SectionTitle>
          <p className="mt-5 max-w-[34rem] font-body text-[1.0625rem] leading-[1.6] text-white/80">
            This page just did to your visit what ConvoForm does to every
            conversation. Now ask your own questions.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <RegisterButton variant="light" />
            <ButtonLink href={demoPath} variant="outlineDark">
              Try a sample form
            </ButtonLink>
          </div>
          <p className="mt-4 font-body text-sm text-white/65">
            Free while ConvoForm is in beta. No credit card.
          </p>
        </div>

        <div className="rounded-xl bg-marketing-paper font-body text-marketing-ink">
          <div className="flex items-center justify-between gap-4 border-b border-marketing-hair px-5 py-4 sm:px-6">
            <p className="font-semibold">
              {visit ? `A visitor, this ${visit.greeting}` : "A visitor"}
            </p>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-300",
                complete
                  ? "bg-marketing-blue-600 text-white"
                  : "bg-marketing-answer-soft text-marketing-blue-700",
              )}
            >
              {complete ? "Finished" : "In progress"}
            </span>
          </div>
          <dl className="px-5 py-2 text-[0.9375rem] sm:px-6">
            {rows.map((row, i) => (
              <div
                key={row.name}
                className="flex min-h-[3.25rem] items-center gap-4 border-b border-marketing-hair-soft py-2 last:border-b-0"
              >
                <dt className="w-28 shrink-0 text-marketing-text">
                  {row.name}
                </dt>
                <dd
                  className={cn(
                    "scene-item flex min-w-0 flex-1 items-center justify-between gap-3 font-medium",
                  )}
                  data-on={!visit || shown > i}
                >
                  <span className="min-w-0">{row.value ?? "Not measured"}</span>
                  {row.value ? (
                    <Check
                      className="size-4 shrink-0 text-marketing-blue-600"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-marketing-hair px-5 py-3.5 text-[0.8125rem] text-marketing-text sm:px-6">
            Worked out in your browser. None of it was sent to us.
          </p>
        </div>
      </div>
    </Section>
  );
}
