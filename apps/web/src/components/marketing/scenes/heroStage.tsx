"use client";

import { Companion } from "@/components/common/companion/companion";
import { cn } from "@/lib/utils";
import { ArrowUp, Check } from "lucide-react";
import { useRef } from "react";
import { SceneControl } from "../sceneControl";
import { type Box, Piece, Stage, u } from "../stage";
import { useSequence } from "../useSequence";

type Line = { from: "form" | "person"; text: string; followUp?: boolean };

const lines: readonly Line[] = [
  { from: "form", text: "Thanks, Priya. How many people will use this?" },
  { from: "person", text: "about 120" },
  { from: "form", text: "And what's your budget?" },
  { from: "person", text: "around 20" },
  {
    from: "form",
    text: "Is that ₹20 lakh a year, or for a month?",
    followUp: true,
  },
  { from: "person", text: "a year" },
  { from: "form", text: "When do you want to go live?" },
  { from: "person", text: "March" },
];

const fields = [
  { name: "Full name", typed: "Priya Nair", saved: "Priya Nair", at: 0 },
  { name: "Team size", typed: "", saved: "120 people", at: 5 },
  { name: "Budget", typed: "", saved: "₹20 lakh/yr", at: 9 },
  { name: "Go live", typed: "", saved: "March 2027", at: 11 },
] as const;

/** Step 3 is the empty conversation; message n is shown from step 4 + n. */
const FIRST_LINE = 4;
const LAST_LINE = FIRST_LINE + lines.length - 1;

const STEP_MS = [
  1500, // the form
  1500, // it complains
  620, // it comes apart
  900, // it becomes a conversation
  1500,
  900,
  1200,
  900,
  1900,
  900,
  1400,
  4800, // the finished record
  450, // fade before the loop
] as const;
const FADE = STEP_MS.length - 1;

type Pair = { form: Box; chat: Box };
type Geometry = {
  card: Pair;
  title: Pair;
  submit: Pair;
  label: (i: number) => Pair;
  input: (i: number) => Pair;
  thread: Box;
  composer: Box;
  record: Box;
};

const wide: Geometry = {
  card: { form: [90, 24, 380, 500, 2], chat: [0, 0, 560, 424, 14] },
  title: { form: [116, 48, 300, 28], chat: [66, 19, 300, 22] },
  submit: { form: [116, 456, 96, 38, 2], chat: [510, 376, 32, 32, 8] },
  label: (i) => ({
    form: [116, 106 + i * 86, 300, 18],
    chat: [18 + i * 133, 482, 124, 16],
  }),
  input: (i) => ({
    form: [116, 128 + i * 86, 328, 40, 0],
    chat: [18 + i * 133, 502, 124, 36, 7],
  }),
  thread: [18, 66, 524, 292],
  composer: [16, 370, 528, 44, 10],
  record: [0, 438, 560, 118, 14],
};

const small: Geometry = {
  card: { form: [14, 20, 322, 500, 2], chat: [0, 0, 350, 410, 14] },
  title: { form: [34, 42, 280, 28], chat: [62, 18, 260, 22] },
  submit: { form: [34, 456, 96, 38, 2], chat: [302, 362, 32, 32, 8] },
  label: (i) => ({
    form: [34, 104 + i * 86, 260, 18],
    chat: [14 + (i % 2) * 164, 464 + Math.floor(i / 2) * 62, 156, 16],
  }),
  input: (i) => ({
    form: [34, 126 + i * 86, 282, 40, 0],
    chat: [14 + (i % 2) * 164, 483 + Math.floor(i / 2) * 62, 158, 34, 7],
  }),
  thread: [14, 64, 322, 284],
  composer: [12, 356, 326, 44, 10],
  record: [0, 424, 350, 164, 14],
};

/** How each loose piece drifts while the form comes apart. */
const drift = [
  [-34, -16, -5],
  [-52, 6, 4],
  [48, -4, -4],
  [-46, 22, -5],
  [54, 20, 5],
  [40, -14, 4],
  [-38, 12, -4],
  [44, 26, 5],
  [-30, 34, -3],
  [62, 14, 9],
] as const;

export function HeroStage() {
  const ref = useRef<HTMLDivElement>(null);
  const { step, phase, canPlay, toggle } = useSequence(ref, STEP_MS, {
    loop: true,
  });

  // The server and still views show the finished conversation.
  const now = phase === "playing" || phase === "paused" ? step : LAST_LINE;
  const fading = now >= FADE;
  const state = now < 2 ? "form" : now === 2 ? "apart" : "chat";
  const chat = state === "chat";
  const visible = lines.slice(0, Math.max(0, now - FIRST_LINE + 1));
  const next = lines[visible.length];
  const typing = chat && !fading && next?.from === "form";

  const place = (key: "card" | "title" | "submit", piece: number) => {
    return placePair(wide[key], small[key], piece);
  };
  const placePair = (large: Pair, compact: Pair, piece: number) => {
    if (chat) return { box: large.chat, compact: compact.chat, turn: 0 };
    if (state === "form")
      return { box: large.form, compact: compact.form, turn: 0 };
    const [dx, dy, turn] = drift[piece] ?? [0, 0, 0];
    const move = ([x, y, ...rest]: Box, amount: number): Box => [
      x + dx * amount,
      y + dy * amount,
      ...rest,
    ];
    return {
      box: move(large.form, 1),
      compact: move(compact.form, 0.35),
      turn,
    };
  };

  return (
    <div ref={ref} className="scene" data-phase={phase} data-step={step}>
      <Stage
        size={[560, 556]}
        compact={[350, 588]}
        still={now === 0}
        role="img"
        aria-label="An ordinary form with an empty required field turns into a conversation. The budget answer “around 20” gets a follow-up question, and the clear answers are saved."
        className={cn(
          "scene-hold transition-opacity duration-300",
          fading && "opacity-0",
          now === 0 && "mk-restart",
        )}
      >
        <Piece
          {...place("card", 99)}
          className={cn(
            "border",
            chat
              ? "border-marketing-hair bg-marketing-paper shadow-[0_24px_60px_-40px_rgba(14,17,22,0.45)]"
              : "border-[#b9bdc4] bg-[#eceded]",
          )}
        >
          <div
            className="mk-layer absolute inset-x-0 border-b border-marketing-hair"
            data-on={chat}
            style={{ height: u(58) }}
          >
            <span
              className="absolute"
              style={{ left: u(16), top: u(14), width: u(38) }}
            >
              <Companion
                mood={typing ? "thinking" : now >= LAST_LINE ? "happy" : "idle"}
                className="h-auto w-full"
              />
            </span>
          </div>
        </Piece>

        <Piece
          box={wide.record}
          compact={small.record}
          shown={chat}
          delay={chat ? 260 : 0}
          className="border border-marketing-hair bg-marketing-paper shadow-[0_24px_60px_-40px_rgba(14,17,22,0.45)]"
        >
          <span
            className="absolute font-medium text-marketing-ink"
            style={{ left: u(18), top: u(14), fontSize: u(13) }}
          >
            New response
          </span>
          <span
            className="absolute text-marketing-text"
            style={{ right: u(18), top: u(14), fontSize: u(13) }}
          >
            {fields.filter((field) => now >= field.at).length} of 4 saved
          </span>
        </Piece>

        <Piece
          box={wide.thread}
          compact={small.thread}
          shown={chat}
          delay={chat ? 320 : 0}
          className="flex flex-col justify-end overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,#000_14%)]"
          style={{ gap: u(8), paddingBottom: u(4) }}
        >
          {visible.map((line) => (
            <p
              key={line.text}
              className={cn(
                "mk-pop w-fit max-w-[84%] shrink-0",
                line.from === "person"
                  ? "ml-auto bg-marketing-answer text-white"
                  : line.followUp
                    ? "bg-marketing-answer-soft shadow-[inset_0_0_0_1px_var(--color-marketing-blue-200)]"
                    : "bg-[#f0f2f5]",
              )}
              style={{
                padding: `${u(8)} ${u(13)}`,
                borderRadius: u(14),
                fontSize: u(14.5),
              }}
            >
              {line.text}
            </p>
          ))}
          {typing ? (
            <p
              className="w-fit shrink-0 bg-[#f0f2f5] text-marketing-text"
              style={{ padding: `${u(8)} ${u(13)}`, borderRadius: u(14) }}
            >
              <span className="scene-dots">
                <i />
                <i />
                <i />
              </span>
            </p>
          ) : null}
        </Piece>

        <Piece
          box={wide.composer}
          compact={small.composer}
          shown={chat}
          delay={chat ? 320 : 0}
          className="flex items-center border border-marketing-hair text-marketing-text"
          style={{ paddingInline: u(14), fontSize: u(14) }}
        >
          Type your answer
        </Piece>

        <Piece
          {...place("title", 0)}
          className="flex items-center whitespace-nowrap text-marketing-ink"
          style={{
            fontFamily: chat ? undefined : "Arial, Helvetica, sans-serif",
            fontWeight: chat ? 600 : 700,
            fontSize: u(chat ? 15 : 20),
          }}
        >
          Demo request
        </Piece>

        {fields.map((field, i) => {
          const label = placePair(wide.label(i), small.label(i), 1 + i);
          const input = placePair(wide.input(i), small.input(i), 5 + i);
          const saved = chat && now >= field.at;
          const missing = now === 1 && i === 2;
          return [
            <Piece
              key={`${field.name}-label`}
              {...label}
              delay={chat ? i * 45 : 0}
              className="flex items-center whitespace-nowrap text-marketing-text"
              style={{
                fontSize: u(chat ? 12.5 : 13.5),
                gap: u(5),
                fontFamily: chat ? undefined : "Arial, Helvetica, sans-serif",
              }}
            >
              {field.name}
              {chat ? null : <span className="text-[#b42318]">*</span>}
              {missing ? (
                <span className="text-[#b42318]" style={{ fontSize: u(12.5) }}>
                  This field is required
                </span>
              ) : null}
            </Piece>,
            <Piece
              key={`${field.name}-input`}
              {...input}
              delay={chat ? 90 + i * 45 : 0}
              className={cn(
                "flex items-center justify-between overflow-hidden whitespace-nowrap border",
                saved
                  ? "border-marketing-blue-200 bg-marketing-answer-soft font-medium text-marketing-ink"
                  : chat
                    ? "border-marketing-hair bg-marketing-mist text-marketing-text"
                    : missing
                      ? "border-[#b42318] bg-white"
                      : "border-[#9ba0a8] bg-white",
              )}
              style={{
                paddingInline: u(8),
                fontSize: u(chat ? 13 : 14),
                fontFamily: chat ? undefined : "Arial, Helvetica, sans-serif",
              }}
            >
              {saved ? (
                <>
                  <span className={field.at ? "mk-pop" : undefined}>
                    {field.saved}
                  </span>
                  <Check
                    className="shrink-0 text-marketing-blue-600"
                    strokeWidth={2.5}
                    style={{ width: u(12), height: u(12) }}
                  />
                </>
              ) : (
                <span>{chat ? "" : field.typed}</span>
              )}
            </Piece>,
          ];
        })}

        <Piece
          {...place("submit", 9)}
          delay={chat ? 160 : 0}
          className={cn(
            "grid place-items-center text-white",
            chat ? "bg-marketing-blue-600" : "bg-[#7a808a]",
            now === 1 && "bg-[#5c626c]",
          )}
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          {chat ? (
            <ArrowUp style={{ width: u(16), height: u(16) }} />
          ) : (
            "Submit"
          )}
        </Piece>
      </Stage>

      <div className="mt-2 flex min-h-11 items-center justify-between gap-4 font-body text-[0.8125rem] text-marketing-text">
        <p>Illustrative data</p>
        {canPlay ? (
          <SceneControl playing={phase === "playing"} onToggle={toggle} />
        ) : null}
      </div>
    </div>
  );
}
