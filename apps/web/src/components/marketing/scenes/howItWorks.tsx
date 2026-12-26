"use client";

import { cn } from "@/lib/utils";
import {
  AlignLeft,
  Banknote,
  CalendarDays,
  Check,
  ClipboardList,
  FileDown,
  FileText,
  Globe,
  GripVertical,
  Inbox,
  MousePointer2,
  PenLine,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  Table2,
  Users,
  Webhook,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Option, OptionTiles } from "../optionTiles";
import { SceneControl } from "../sceneControl";
import { type Box, Layer, Piece, Stage, u } from "../stage";
import { useSequence } from "../useSequence";
import { logTried } from "../visitLog";

type Source = "ai" | "gform" | "sheet" | "manual";
type Place = "web" | "mobile" | "telegram";
type Target = "response" | "webhook" | "sheet" | "csv";

const sources: ReadonlyArray<Option<Source>> = [
  { id: "ai", label: "AI prompt", icon: Sparkles },
  { id: "gform", label: "Google Form", icon: ClipboardList },
  { id: "sheet", label: "Google Sheet", icon: Table2 },
  { id: "manual", label: "By hand", icon: PenLine },
];

const places: ReadonlyArray<Option<Place>> = [
  { id: "web", label: "Web browser", icon: Globe },
  { id: "mobile", label: "Mobile", icon: Smartphone },
  { id: "telegram", label: "Telegram", icon: Send },
];

const targets: ReadonlyArray<Option<Target>> = [
  { id: "response", label: "Response", icon: Inbox },
  { id: "webhook", label: "Webhook", icon: Webhook },
  { id: "sheet", label: "Google Sheet", icon: Table2 },
  { id: "csv", label: "CSV file", icon: FileDown },
];

const fields = [
  { name: "Full name", type: "Text", icon: AlignLeft, value: "Priya Nair" },
  { name: "Team size", type: "Number", icon: Users, value: "120" },
  { name: "Budget", type: "Text", icon: Banknote, value: "₹20 lakh / year" },
  { name: "Go live", type: "Date", icon: CalendarDays, value: "2027-03-01" },
] as const;

const exchanges = [
  { ask: "Hi! What's your full name?", answer: "Priya Nair", saves: 0 },
  { ask: "How many people will use this?", answer: "120", saves: 1 },
  { ask: "What's your budget?", answer: "around 20" },
  { ask: "Is that ₹20 lakh a year, or a month?", answer: "a year", saves: 2 },
  { ask: "When do you want to go live?", answer: "1 March", saves: 3 },
] as const;

/** Every exchange takes three steps: ask, answer, save. */
const STEP_MS = [
  ...exchanges.flatMap(() => [1300, 1000, 700]),
  4200, // everything has landed
] as const;
const FINISHED = exchanges.length * 3;

const W = 380;
const H = 430;

function Frame({ children }: { children: ReactNode }) {
  return <Stage size={[W, H]}>{children}</Stage>;
}

/** The bar at the top of a mock window. */
function Bar({
  on,
  icon: Icon,
  children,
}: { on: boolean; icon: typeof Globe; children: ReactNode }) {
  return (
    <Layer
      on={on}
      className="absolute inset-x-0 top-0 flex items-center font-medium text-marketing-ink"
      style={{
        height: u(40),
        gap: u(8),
        paddingInline: u(14),
        fontSize: u(13),
      }}
    >
      <Icon
        className="shrink-0 text-marketing-text"
        style={{ width: u(15), height: u(15) }}
      />
      {children}
    </Layer>
  );
}

const windowClass =
  "border border-marketing-hair bg-marketing-paper overflow-hidden";

function SourceStage({ mode }: { mode: Source }) {
  const boxes: Record<Source, (i: number) => Box> = {
    ai: (i) => [14, 172 + i * 60, 352, 50, 8],
    gform: (i) => [14, 118 + i * 74, 352, 64, 6],
    sheet: (i) => [38 + i * 85.5, 80, 85.5, 32, 0],
    manual: (i) => [14, 54 + i * 60, 352, 50, 8],
  };

  return (
    <Frame>
      <Piece
        box={[0, 0, W, H, 12]}
        className={cn(windowClass, mode === "gform" && "bg-[#f0f2f5]")}
      >
        <div
          className="absolute inset-x-0 border-b border-marketing-hair bg-marketing-paper"
          style={{ height: u(40) }}
        />
        <Bar on={mode === "ai"} icon={Sparkles}>
          Describe your form
        </Bar>
        <Bar on={mode === "gform"} icon={ClipboardList}>
          Google Forms, importing 4 questions
        </Bar>
        <Bar on={mode === "sheet"} icon={Table2}>
          Google Sheets, columns become questions
        </Bar>
        <Bar on={mode === "manual"} icon={PenLine}>
          New form
        </Bar>

        <Layer on={mode === "sheet"} className="absolute inset-0">
          {Array.from({ length: 12 }, (_, row) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed grid lines
              key={row}
              className="absolute inset-x-0 flex items-center border-b border-marketing-hair-soft text-marketing-text"
              style={{
                top: u(52 + row * 32),
                height: u(32),
                paddingLeft: u(14),
                fontSize: u(11),
              }}
            >
              {row === 0 ? null : row}
              {row === 0
                ? ["A", "B", "C", "D"].map((letter, i) => (
                    <span
                      key={letter}
                      className="absolute text-center"
                      style={{ left: u(38 + i * 85.5), width: u(85.5) }}
                    >
                      {letter}
                    </span>
                  ))
                : null}
            </div>
          ))}
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="absolute bottom-0 border-l border-marketing-hair-soft"
              style={{ left: u(38 + i * 85.5), top: u(40) }}
            />
          ))}
        </Layer>
      </Piece>

      {/* The prompt, or the title card of an imported form. */}
      <Piece
        box={
          mode === "ai"
            ? [14, 54, 352, 100, 8]
            : mode === "gform"
              ? [14, 54, 352, 52, 6]
              : [14, 54, 352, 50, 8]
        }
        shown={mode === "ai" || mode === "gform"}
        className={cn(
          "border",
          mode === "ai"
            ? "border-marketing-blue-600 bg-marketing-paper shadow-[0_0_0_3px_var(--color-marketing-answer-soft)]"
            : "border-marketing-hair border-t-[3px] border-t-marketing-ink bg-marketing-paper",
        )}
      >
        <Layer
          on={mode === "ai"}
          className="absolute inset-0"
          style={{ padding: u(12), fontSize: u(14) }}
        >
          <span className={mode === "ai" ? "mk-caret" : undefined}>
            A demo request form. Ask for their name, team size, yearly budget
            and when they want to go live.
          </span>
        </Layer>
        <Layer
          on={mode === "gform"}
          className="absolute inset-0 flex items-center font-medium"
          style={{ paddingInline: u(14), fontSize: u(15) }}
        >
          Demo request
        </Layer>
      </Piece>

      {fields.map((field, i) => {
        const Icon = field.icon;
        const cell = mode === "sheet";
        return (
          <Piece
            key={field.name}
            box={boxes[mode](i)}
            delay={i * 55}
            className={cn(
              "border",
              cell
                ? "border-marketing-blue-200 bg-marketing-answer-soft"
                : "border-marketing-hair bg-marketing-paper",
            )}
          >
            <span
              className="absolute whitespace-nowrap font-medium text-marketing-ink transition-[left,top] duration-700 ease-[var(--mk-travel)]"
              style={{
                left: u(cell ? 8 : mode === "gform" ? 14 : 40),
                top: u(cell ? 7 : mode === "gform" ? 10 : 15),
                fontSize: u(cell ? 12.5 : 14),
              }}
            >
              {field.name}
            </span>
            <Layer
              on={mode === "ai" || mode === "manual"}
              className="absolute inset-0 flex items-center justify-between text-marketing-text"
              style={{ paddingInline: u(14), fontSize: u(12.5) }}
            >
              {mode === "manual" ? (
                <GripVertical style={{ width: u(15), height: u(15) }} />
              ) : (
                <Icon
                  className="text-marketing-blue-600"
                  style={{ width: u(15), height: u(15) }}
                />
              )}
              {field.type}
            </Layer>
            <Layer
              on={mode === "gform"}
              className="absolute text-marketing-text"
              style={{ left: u(14), right: u(14), top: u(34), fontSize: u(12) }}
            >
              <span
                className="block w-1/2 border-b border-dotted border-marketing-slate"
                style={{ paddingBottom: u(3) }}
              >
                Short answer text
              </span>
              <Check
                className="absolute text-marketing-blue-600"
                strokeWidth={2.5}
                style={{ right: 0, top: u(-10), width: u(16), height: u(16) }}
              />
            </Layer>
          </Piece>
        );
      })}

      <Piece
        box={mode === "manual" ? [14, 298, 352, 44, 8] : [14, 350, 352, 44, 8]}
        shown={mode === "manual"}
        className="flex items-center justify-center border border-dashed border-marketing-slate text-marketing-text"
        style={{ gap: u(6), fontSize: u(13.5) }}
      >
        <Plus style={{ width: u(14), height: u(14) }} />
        Add a question
        <MousePointer2
          className="absolute fill-marketing-ink text-white"
          style={{ right: u(96), bottom: u(-12), width: u(20), height: u(20) }}
        />
      </Piece>
    </Frame>
  );
}

function PlaceStage({ mode, step }: { mode: Place; step: number }) {
  const index = Math.min(Math.floor(step / 3), exchanges.length - 1);
  const exchange = exchanges[index] ?? exchanges[0];
  const before = exchanges[index - 1];
  const answered = step >= FINISHED || step % 3 >= 1;
  const chat = mode === "telegram";
  const phone = mode !== "web";
  const field =
    fields["saves" in exchange ? exchange.saves : 2]?.name ?? "Budget";

  return (
    <Frame>
      <Piece
        box={phone ? [74, 0, 232, H, 30] : [0, 30, W, 340, 12]}
        className={cn(
          "overflow-hidden border bg-marketing-paper",
          phone
            ? "border-[#1b2130] shadow-[0_0_0_calc(5*var(--u))_#1b2130]"
            : "border-marketing-hair",
          chat && "bg-[#e9edf3]",
        )}
        style={phone ? { height: u(H - 10), marginTop: u(5) } : undefined}
      >
        <Layer
          on={mode === "web"}
          className="absolute inset-x-0 flex items-center border-b border-marketing-hair bg-marketing-mist"
          style={{ height: u(40), gap: u(6), paddingInline: u(14) }}
        >
          {[0, 1, 2].map((dot) => (
            <i
              key={dot}
              className="rounded-full bg-[#cfd4dc]"
              style={{ width: u(9), height: u(9) }}
            />
          ))}
          <span
            className="mx-auto rounded bg-marketing-paper text-marketing-text"
            style={{ padding: `${u(3)} ${u(26)}`, fontSize: u(12) }}
          >
            convoform.com/view/demo-request
          </span>
        </Layer>
        <Layer
          on={mode === "mobile"}
          className="absolute inset-x-0 text-center text-marketing-text"
          style={{ top: u(14), fontSize: u(11) }}
        >
          convoform.com
        </Layer>
        <Layer
          on={chat}
          className="absolute inset-x-0 flex items-center border-b border-marketing-hair bg-marketing-paper font-medium"
          style={{
            height: u(54),
            gap: u(9),
            paddingInline: u(14),
            fontSize: u(13.5),
          }}
        >
          <span
            className="grid place-items-center rounded-full bg-marketing-ink text-white"
            style={{ width: u(28), height: u(28), fontSize: u(12) }}
          >
            D
          </span>
          <span>
            Demo request
            <span
              className="block font-normal text-marketing-text"
              style={{ fontSize: u(11.5) }}
            >
              bot
            </span>
          </span>
        </Layer>
      </Piece>

      {/* Progress, in the ConvoForm page only. */}
      <Piece
        box={phone ? [98, 48, 184, 5, 3] : [36, 96, 308, 5, 3]}
        shown={!chat}
        className="overflow-hidden bg-marketing-hair"
      >
        <span
          className="block h-full origin-left bg-marketing-ink transition-transform duration-500"
          style={{
            transform: `scaleX(${Math.min(1, (index + (answered ? 1 : 0)) / exchanges.length)})`,
          }}
        />
      </Piece>

      {/* The exchange before this one, which only a chat keeps on screen. */}
      <Piece
        box={[84, 84, 212, 130]}
        shown={chat && before !== undefined}
        className="flex flex-col justify-end"
        style={{ gap: u(6), fontSize: u(12.5) }}
      >
        <span
          className="mr-auto max-w-[86%] bg-marketing-paper"
          style={{ padding: `${u(7)} ${u(10)}`, borderRadius: u(11) }}
        >
          {before?.ask}
        </span>
        <span
          className="ml-auto bg-marketing-answer text-white"
          style={{ padding: `${u(7)} ${u(10)}`, borderRadius: u(11) }}
        >
          {before?.answer}
        </span>
      </Piece>

      <Piece
        box={phone ? [98, 84, 184, 18] : [36, 122, 308, 18]}
        shown={!chat}
        className="text-marketing-text"
        style={{ fontSize: u(12.5) }}
      >
        {field}
      </Piece>

      <Piece
        box={
          chat
            ? [84, 224, 176, 48, 11]
            : phone
              ? [98, 106, 184, 80]
              : [36, 144, 308, 60]
        }
        className={cn(
          "font-medium text-marketing-ink",
          chat && "flex items-center bg-marketing-paper font-normal",
        )}
        style={{
          fontSize: u(chat ? 12.5 : phone ? 18 : 20),
          lineHeight: 1.25,
          paddingInline: chat ? u(10) : 0,
        }}
      >
        <span key={exchange.ask} className="mk-pop">
          {exchange.ask}
        </span>
      </Piece>

      <Piece
        box={
          chat
            ? answered
              ? [214, 280, 82, 34, 11]
              : [214, 292, 82, 34, 11]
            : phone
              ? [98, 214, 184, 44, 8]
              : [36, 226, 308, 46, 8]
        }
        shown={!chat || answered}
        className={cn(
          "flex items-center whitespace-nowrap border",
          chat
            ? "justify-center border-marketing-answer bg-marketing-answer text-white"
            : answered
              ? "border-marketing-blue-600 bg-marketing-paper text-marketing-ink"
              : "border-marketing-hair bg-marketing-paper text-marketing-text",
        )}
        style={{
          fontSize: u(chat ? 12.5 : 15),
          paddingInline: chat ? 0 : u(12),
        }}
      >
        {answered ? (
          <span key={exchange.answer} className="mk-pop">
            {exchange.answer}
          </span>
        ) : (
          <span className="mk-caret">Type here...</span>
        )}
      </Piece>

      <Piece
        box={
          chat
            ? [84, 384, 212, 32, 16]
            : phone
              ? [98, 272, 184, 40, 8]
              : [36, 288, 96, 38, 8]
        }
        className={cn(
          "flex items-center border",
          chat
            ? "border-marketing-hair bg-marketing-paper text-marketing-text"
            : "justify-center border-marketing-ink bg-marketing-ink font-medium text-white",
        )}
        style={{ fontSize: u(13), paddingInline: u(12) }}
      >
        {chat ? "Message" : "Answer"}
      </Piece>
    </Frame>
  );
}

/** Where a value starts in the CSV line, in 6.7px monospace characters. */
const csvStart = fields.map((_, i) => {
  const before = fields
    .slice(0, i)
    .reduce((sum, field) => sum + field.value.length + 1, 0);
  return 16 + before * 6.7;
});
const csvKeyStart = fields.map((_, i) => {
  const before = fields
    .slice(0, i)
    .reduce((sum, field) => sum + field.name.length + 1, 0);
  return 16 + before * 6.7;
});

function TargetStage({ mode, saved }: { mode: Target; saved: number[] }) {
  const code = mode === "webhook" || mode === "csv";
  const done = saved.length === fields.length;

  const keyBox: Record<Target, (i: number) => Box> = {
    response: (i) => [16, 142 + i * 46, 110, 46],
    webhook: (i) => [46, 172 + i * 26, 100, 24],
    sheet: (i) => [38 + i * 85.5, 72, 85.5, 32],
    csv: (i) => [csvKeyStart[i] ?? 0, 96, 90, 24],
  };
  const valueBox: Record<Target, (i: number) => Box> = {
    response: (i) => [130, 149 + i * 46, 234, 32, 6],
    webhook: (i) => [146, 172 + i * 26, 170, 24, 4],
    sheet: (i) => [38 + i * 85.5, 136, 85.5, 32, 0],
    csv: (i) => [
      (csvStart[i] ?? 0) - 2,
      122,
      ((fields[i]?.value.length ?? 0) + (i < 3 ? 1 : 0)) * 6.7 + 4,
      24,
      4,
    ],
  };

  return (
    <Frame>
      <Piece box={[0, 0, W, H, 12]} className={windowClass}>
        <div
          className="absolute inset-x-0 border-b border-marketing-hair"
          style={{ height: u(40) }}
        />
        <Bar on={mode === "response"} icon={Inbox}>
          Responses
        </Bar>
        <Bar on={mode === "webhook"} icon={Webhook}>
          POST api.example.com/leads
        </Bar>
        <Bar on={mode === "sheet"} icon={Table2}>
          Google Sheets, Leads 2027
        </Bar>
        <Bar on={mode === "csv"} icon={FileText}>
          demo-request.csv
        </Bar>

        <Layer on={mode === "response"} className="absolute inset-0">
          <div
            className="absolute flex items-baseline justify-between"
            style={{ left: u(16), right: u(16), top: u(56) }}
          >
            <span className="font-semibold" style={{ fontSize: u(18) }}>
              {saved.includes(0) ? "Priya Nair" : "New response"}
            </span>
            <span
              className={cn(
                "rounded-full",
                done
                  ? "bg-marketing-ink text-white"
                  : "bg-marketing-answer-soft text-marketing-blue-700",
              )}
              style={{ padding: `${u(3)} ${u(10)}`, fontSize: u(12) }}
            >
              {done ? "Finished" : "In progress"}
            </span>
          </div>
          <span
            className="absolute text-marketing-text"
            style={{ left: u(16), top: u(84), fontSize: u(12.5) }}
          >
            Web, Bengaluru, India
          </span>
          {[0, 1, 2, 3, 4].map((line) => (
            <div
              key={line}
              className="absolute border-t border-marketing-hair-soft"
              style={{ left: u(16), right: u(16), top: u(142 + line * 46) }}
            />
          ))}
          <p
            className={cn(
              "absolute text-marketing-muted transition-opacity duration-300",
              !done && "opacity-0",
            )}
            style={{
              left: u(16),
              right: u(16),
              top: u(344),
              fontSize: u(13),
            }}
          >
            <b className="font-medium text-marketing-ink">Summary.</b> Priya
            wants a demo for 120 people, with ₹20 lakh a year to spend and a
            March start.
          </p>
        </Layer>

        <Layer
          on={mode === "webhook"}
          className="absolute inset-0 whitespace-pre mk-mono text-marketing-text"
          style={{ fontSize: u(12), lineHeight: u(26) }}
        >
          <span className="absolute" style={{ left: u(16), top: u(52) }}>
            {`{
  "type": "response.completed",
  "formName": "Demo request",
  "fields": {`}
          </span>
          <span className="absolute" style={{ left: u(16), top: u(276) }}>
            {"  }\n}"}
          </span>
          <span
            className={cn(
              "absolute flex items-center font-body text-marketing-ink transition-opacity duration-300",
              !done && "opacity-0",
            )}
            style={{
              left: u(16),
              right: u(16),
              top: u(366),
              gap: u(8),
              fontSize: u(13),
            }}
          >
            <Check
              className="text-marketing-blue-600"
              strokeWidth={2.5}
              style={{ width: u(15), height: u(15) }}
            />
            200 OK in 184 ms, signature verified
          </span>
        </Layer>

        <Layer on={mode === "sheet"} className="absolute inset-0">
          {Array.from({ length: 12 }, (_, row) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed grid lines
              key={row}
              className="absolute inset-x-0 flex items-center border-b border-marketing-hair-soft text-marketing-text"
              style={{
                top: u(40 + row * 32),
                height: u(32),
                paddingLeft: u(14),
                fontSize: u(11),
              }}
            >
              {row === 0 ? null : row}
            </div>
          ))}
          {["Arjun Menon", "45", "₹8 lakh / year", "2027-02-10"].map(
            (value, i) => (
              <span
                key={value}
                className="absolute overflow-hidden whitespace-nowrap border-l border-marketing-hair-soft text-marketing-muted"
                style={{
                  left: u(38 + i * 85.5),
                  top: u(104),
                  width: u(85.5),
                  lineHeight: u(32),
                  paddingInline: u(7),
                  fontSize: u(11.5),
                }}
              >
                {value}
              </span>
            ),
          )}
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="absolute bottom-0 border-l border-marketing-hair-soft"
              style={{ left: u(38 + i * 85.5), top: u(40) }}
            />
          ))}
        </Layer>

        <Layer on={mode === "csv"} className="absolute inset-0">
          <span
            className={cn(
              "absolute flex items-center rounded-lg border border-marketing-hair transition-opacity duration-300",
              !done && "opacity-0",
            )}
            style={{
              left: u(16),
              right: u(16),
              top: u(186),
              gap: u(12),
              padding: u(14),
              fontSize: u(13),
            }}
          >
            <FileDown
              className="shrink-0 text-marketing-blue-600"
              style={{ width: u(20), height: u(20) }}
            />
            <span>
              <b className="font-medium">demo-request.csv</b>
              <span className="block text-marketing-text">
                Downloaded, one row per response
              </span>
            </span>
          </span>
        </Layer>
      </Piece>

      {fields.map((field, i) => {
        const on = saved.includes(i);
        const quoted = mode === "webhook";
        const keyText = quoted ? `"${field.name}":` : field.name;
        return [
          <Piece
            key={`${field.name}-key`}
            box={keyBox[mode](i)}
            delay={i * 40}
            className={cn(
              "flex items-center whitespace-nowrap text-marketing-text",
              code && "mk-mono",
              mode === "sheet" && "font-medium text-marketing-ink",
            )}
            style={{
              fontSize: u(
                code ? (quoted ? 12 : 11) : mode === "sheet" ? 12 : 13.5,
              ),
              paddingLeft: mode === "sheet" ? u(7) : 0,
            }}
          >
            {keyText}
            {mode === "csv" && i < 3 ? "," : ""}
          </Piece>,
          <Piece
            key={`${field.name}-value`}
            box={valueBox[mode](i)}
            delay={40 + i * 40}
            className={cn(
              "flex items-center overflow-hidden whitespace-nowrap",
              on
                ? "bg-marketing-answer-soft text-marketing-ink"
                : "text-marketing-text",
              code ? "mk-mono" : "font-medium",
            )}
            style={{
              fontSize: u(
                code ? (quoted ? 12 : 11) : mode === "sheet" ? 11.5 : 14,
              ),
              paddingInline: u(
                mode === "response" ? 10 : mode === "csv" ? 2 : 7,
              ),
            }}
          >
            {on ? (
              <span className="mk-pop">
                {quoted ? `"${field.value}"` : field.value}
                {mode === "csv" && i < 3 ? "," : ""}
              </span>
            ) : mode === "response" ? (
              "Waiting"
            ) : quoted ? (
              "null"
            ) : (
              ""
            )}
          </Piece>,
        ];
      })}
    </Frame>
  );
}

function Column({
  title,
  detail,
  children,
  tiles,
  pulse,
}: {
  title: string;
  detail: string;
  children: ReactNode;
  tiles: ReactNode;
  /** Changes when something passes from this column to the next. */
  pulse?: string | number | null;
}) {
  return (
    <div className="relative min-w-0 border-b border-marketing-hair px-5 pb-8 pt-7 last:border-b-0 sm:px-8 lg:border-b-0 lg:border-r lg:px-6 lg:last:border-r-0">
      <h3 className="font-display text-lg font-semibold leading-tight tracking-[-0.015em]">
        {title}
      </h3>
      <p className="mt-1 font-body text-[0.9375rem] leading-normal text-marketing-muted">
        {detail}
      </p>
      <div className="mx-auto mt-5 max-w-[26rem]">{tiles}</div>
      <div className="mx-auto mt-5 max-w-[26rem]">{children}</div>
      {pulse === null || pulse === undefined ? null : (
        <span
          key={pulse}
          aria-hidden="true"
          className="mk-handoff absolute right-0 top-[60%] z-10 hidden h-2.5 w-9 rounded-full bg-marketing-blue-600 lg:block"
        />
      )}
    </div>
  );
}

/**
 * The whole product in one picture: where a form starts, where people answer
 * it, and where the answers go. Three independent choices over one story.
 */
export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<Source>("ai");
  const [place, setPlace] = useState<Place>("web");
  const [target, setTarget] = useState<Target>("response");
  const [touched, setTouched] = useState(false);
  const { step, phase, canPlay, toggle } = useSequence(ref, STEP_MS, {
    loop: true,
  });

  const running = phase === "playing" || phase === "paused";
  const now = running ? Math.min(step, FINISHED) : FINISHED;
  const saved = exchanges.flatMap((exchange, i) =>
    "saves" in exchange && now >= i * 3 + 2 ? [exchange.saves] : [],
  );

  // Until someone chooses, each new round shows other options.
  const round = useRef(0);
  useEffect(() => {
    if (phase !== "playing" || step !== STEP_MS.length || touched) return;
    round.current += 1;
    const at = round.current;
    setSource(sources[at % sources.length]?.id ?? "ai");
    setPlace(places[at % places.length]?.id ?? "web");
    setTarget(targets[at % targets.length]?.id ?? "response");
  }, [phase, step, touched]);

  const choose =
    <Id extends string>(set: (id: Id) => void) =>
    (id: Id) => {
      setTouched(true);
      logTried("How it works");
      set(id);
    };

  return (
    <div ref={ref} className="scene" data-phase={phase}>
      <div className="grid border-y border-marketing-hair lg:grid-cols-3">
        <Column
          title="Start from what you have"
          detail="Describe it, import it, or build it."
          pulse={running && now === 0 ? `source-${source}` : null}
          tiles={
            <OptionTiles
              label="Where the form comes from"
              options={sources}
              value={source}
              onChange={choose<Source>(setSource)}
            />
          }
        >
          <SourceStage mode={source} />
        </Column>
        <Column
          title="People answer where they are"
          detail="One question at a time, with follow-ups."
          pulse={running && now % 3 === 2 && now < FINISHED ? now : null}
          tiles={
            <OptionTiles
              label="Where the form is answered"
              options={places}
              value={place}
              onChange={choose<Place>(setPlace)}
            />
          }
        >
          <PlaceStage mode={place} step={now} />
        </Column>
        <Column
          title="Clean data lands where you work"
          detail="The same answers, in the shape you need."
          tiles={
            <OptionTiles
              label="Where the answers go"
              options={targets}
              value={target}
              onChange={choose<Target>(setTarget)}
            />
          }
        >
          <TargetStage mode={target} saved={saved} />
        </Column>
      </div>
      <div className="flex min-h-11 items-center justify-between gap-4 px-5 font-body text-[0.8125rem] text-marketing-text sm:px-8 lg:px-6">
        <p>Illustrative data. Choose any option to see it change.</p>
        {canPlay ? (
          <SceneControl playing={phase === "playing"} onToggle={toggle} />
        ) : null}
      </div>
    </div>
  );
}
