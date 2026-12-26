"use client";

import "../scenes.css";
import {
  Companion,
  type CompanionMood,
} from "@/components/common/companion/companion";
import { cn } from "@/lib/utils";
import {
  Check,
  ChevronDown,
  Palette,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useRef, useState } from "react";
import { useRotation } from "../useSequence";
import { logTried } from "../visitLog";

type Screen = "landing" | "questions" | "ending";

/** The seven presets the form editor ships, with its exact colours. */
const themes = [
  { name: "Default", bg: "#F9FAFB", font: "#020817", button: "#020817" },
  { name: "Slate", bg: "#F8FAFC", font: "#0F172A", button: "#0F172A" },
  { name: "Ocean", bg: "#F0F9FF", font: "#082F49", button: "#075985" },
  { name: "Forest", bg: "#F0FDF4", font: "#052E16", button: "#166534" },
  { name: "Sunset", bg: "#FFF7ED", font: "#431407", button: "#9A3412" },
  { name: "Rose", bg: "#FFF1F2", font: "#4C0519", button: "#9F1239" },
  { name: "Sand", bg: "#FAF8F5", font: "#292524", button: "#57534E" },
] as const;

const corners = [
  { name: "Square", radius: 2 },
  { name: "Rounded", radius: 10 },
  { name: "Pill", radius: 999 },
] as const;

const sizes = [
  { name: "Small", scale: 0.88 },
  { name: "Medium", scale: 1 },
  { name: "Large", scale: 1.14 },
] as const;

const start = {
  title: "See it with your own team",
  message: "Four quick questions, then we'll set up your demo.",
  button: "Get started",
  questions: [
    "What's your full name?",
    "How many people will use it?",
    "What's your yearly budget?",
    "When do you want to go live?",
  ],
  endTitle: "Thank you, that's everything",
  endMessage: "We'll reply within one working day.",
};

/** What the character points at. The order is a short tour of the editor. */
const tips: ReadonlyArray<{
  id: string;
  label: string;
  text: string;
  mood: CompanionMood;
  screen: Screen;
  area: "screens" | "words" | "preview" | "design";
}> = [
  {
    id: "screens",
    label: "Three screens",
    text: "A form has three screens: welcome, questions and ending. That's the whole structure.",
    mood: "talking",
    screen: "landing",
    area: "screens",
  },
  {
    id: "words",
    label: "Edit the words",
    text: "Click any text on the left and type. The preview changes with every key.",
    mood: "idle",
    screen: "questions",
    area: "words",
  },
  {
    id: "design",
    label: "Change the design",
    text: "Pick a theme, corners and text size here. Everyone sees it once you publish.",
    mood: "talking",
    screen: "questions",
    area: "design",
  },
  {
    id: "preview",
    label: "See it live",
    text: "This is what people get. Click it to move from one screen to the next.",
    mood: "happy",
    screen: "ending",
    area: "preview",
  },
];

const inputClass =
  "block w-full rounded-md border border-marketing-hair bg-marketing-paper px-3 py-2 font-body text-sm leading-normal text-marketing-ink transition-colors duration-150 hover:border-marketing-slate focus:border-marketing-blue-600 focus:outline-none focus:ring-2 focus:ring-marketing-blue-600/20";

function TextField({
  label,
  value,
  onChange,
  long = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  long?: boolean;
}) {
  return (
    <label className="block font-body text-[0.8125rem] font-medium text-marketing-muted">
      <span className="mb-1.5 block">{label}</span>
      {long ? (
        <textarea
          rows={2}
          maxLength={140}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(inputClass, "resize-none font-normal")}
        />
      ) : (
        <input
          type="text"
          maxLength={60}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(inputClass, "font-normal")}
        />
      )}
    </label>
  );
}

/** Rings the part of the editor the current tip is about. */
function Pointed({
  on,
  children,
  className,
}: { on: boolean; children: ReactNode; className?: string }) {
  return (
    <div
      data-pointed={on || undefined}
      className={cn(
        "relative min-w-0 transition-shadow duration-300",
        on &&
          "z-10 shadow-[inset_0_0_0_2px_var(--color-marketing-blue-600),0_0_0_5px_rgba(37,99,235,0.12)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Choices<T extends { name: string }>({
  label,
  options,
  index,
  onChange,
}: {
  label: string;
  options: readonly T[];
  index: number;
  onChange: (index: number) => void;
}) {
  return (
    <fieldset>
      <legend className="font-body text-[0.8125rem] font-medium text-marketing-muted">
        {label}
      </legend>
      <div className="mt-1.5 grid grid-cols-3 gap-0.5 rounded-lg bg-[#eceef2] p-0.5">
        {options.map((option, i) => (
          <button
            key={option.name}
            type="button"
            aria-pressed={i === index}
            onClick={() => onChange(i)}
            className={cn(
              "min-h-9 rounded-md font-body text-[0.8125rem] transition-colors duration-150",
              i === index
                ? "bg-marketing-paper font-medium text-marketing-ink shadow-[0_1px_2px_rgba(14,17,22,0.12)]"
                : "text-marketing-muted hover:text-marketing-ink",
            )}
          >
            {option.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** A working copy of the form editor. Nothing typed here leaves the page. */
export function EditorMock() {
  const ref = useRef<HTMLDivElement>(null);
  const tour = useRotation(ref, tips.length, 5200);
  const [touched, setTouched] = useState(false);
  const [screen, setScreen] = useState<Screen>("landing");
  const [form, setForm] = useState(start);
  const [question, setQuestion] = useState(0);
  const [theme, setTheme] = useState(0);
  const [corner, setCorner] = useState(1);
  const [size, setSize] = useState(1);

  const tip = tips[tour.index] ?? tips[0];
  const shownScreen = touched ? screen : tip?.screen ?? "landing";
  const area = tip?.area;

  /** The first real edit ends the tour and keeps the visitor's screen. */
  const edit = (change: () => void) => {
    logTried("Form editor");
    if (!touched) {
      setTouched(true);
      setScreen(shownScreen);
      tour.select(tour.index);
    }
    change();
  };
  const update = (patch: Partial<typeof start>) =>
    edit(() => setForm((current) => ({ ...current, ...patch })));
  const open = (next: Screen) => edit(() => setScreen(next));

  const colors = themes[theme] ?? themes[0];
  const radius = corners[corner]?.radius ?? 10;
  const scale = sizes[size]?.scale ?? 1;
  const at = Math.min(question, form.questions.length - 1);
  const changed = theme !== 0 || corner !== 1 || size !== 1 || form !== start;

  const panels: ReadonlyArray<{
    id: Screen;
    name: string;
    body: ReactNode;
  }> = [
    {
      id: "landing",
      name: "Landing screen",
      body: (
        <>
          <TextField
            label="Title"
            value={form.title}
            onChange={(title) => update({ title })}
          />
          <TextField
            label="Message"
            long
            value={form.message}
            onChange={(message) => update({ message })}
          />
          <TextField
            label="Button text"
            value={form.button}
            onChange={(button) => update({ button })}
          />
        </>
      ),
    },
    {
      id: "questions",
      name: "Questions screen",
      body: (
        <>
          <ul className="grid gap-2">
            {form.questions.map((text, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: text is edited in place
              <li key={i} className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label={`Question ${i + 1}`}
                  maxLength={90}
                  value={text}
                  onFocus={() => edit(() => setQuestion(i))}
                  onChange={(event) =>
                    update({
                      questions: form.questions.map((item, j) =>
                        j === i ? event.target.value : item,
                      ),
                    })
                  }
                  className={cn(inputClass, i === at && "border-marketing-ink")}
                />
                <button
                  type="button"
                  aria-label={`Remove question ${i + 1}`}
                  disabled={form.questions.length === 1}
                  onClick={() =>
                    update({
                      questions: form.questions.filter((_, j) => j !== i),
                    })
                  }
                  className="grid size-9 shrink-0 place-items-center rounded-md text-marketing-text transition-colors duration-150 hover:bg-[#eceef2] hover:text-marketing-ink disabled:opacity-30"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={form.questions.length >= 6}
            onClick={() =>
              edit(() => {
                setForm((current) => ({
                  ...current,
                  questions: [
                    ...current.questions,
                    "What should we know before the call?",
                  ],
                }));
                setQuestion(form.questions.length);
              })
            }
            className="inline-flex min-h-9 items-center gap-1.5 justify-self-start rounded-md px-2 font-body text-sm font-medium text-marketing-blue-700 hover:bg-marketing-answer-soft disabled:opacity-40"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add a question
          </button>
        </>
      ),
    },
    {
      id: "ending",
      name: "Ending screen",
      body: (
        <>
          <TextField
            label="Title"
            value={form.endTitle}
            onChange={(endTitle) => update({ endTitle })}
          />
          <TextField
            label="Message"
            long
            value={form.endMessage}
            onChange={(endMessage) => update({ endMessage })}
          />
        </>
      ),
    },
  ];

  const buttonStyle: CSSProperties = {
    backgroundColor: colors.button,
    borderRadius: radius,
    fontSize: `${0.9375 * scale}rem`,
  };

  const advance = () =>
    edit(() => {
      if (shownScreen === "landing") {
        setQuestion(0);
        setScreen("questions");
      } else if (shownScreen === "questions") {
        if (at < form.questions.length - 1) setQuestion(at + 1);
        else setScreen("ending");
      } else setScreen("landing");
    });

  return (
    <div ref={ref} className="text-marketing-ink">
      <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="flex min-h-14 items-center gap-3.5">
          <Companion size={42} mood={tip?.mood} />
          <p
            key={tip?.id}
            className="mk-pop max-w-[52ch] font-body text-[0.9375rem] leading-[1.45] text-marketing-muted"
          >
            {tip?.text}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tips.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={i === tour.index}
              onClick={() => {
                tour.select(i);
                setTouched(true);
                setScreen(item.screen);
              }}
              className={cn(
                "min-h-9 rounded-lg border px-3 font-body text-[0.8125rem] font-medium transition-colors duration-150",
                i === tour.index
                  ? "border-marketing-blue-600 bg-marketing-answer-soft text-marketing-blue-700"
                  : "border-marketing-hair bg-marketing-paper text-marketing-muted hover:border-marketing-slate hover:text-marketing-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        role="group"
        aria-label="Try the form editor"
        {...tour.holdProps}
        className="overflow-hidden rounded-xl border border-marketing-hair bg-marketing-paper shadow-[0_30px_70px_-50px_rgba(14,17,22,0.5)]"
      >
        <div className="flex h-12 items-center gap-3 border-b border-marketing-hair px-4 font-body text-sm">
          <span className="font-medium">Demo request</span>
          <span className="hidden text-marketing-text sm:inline">
            Draft, sample form
          </span>
          <button
            type="button"
            onClick={() =>
              edit(() => {
                setForm(start);
                setTheme(0);
                setCorner(1);
                setSize(1);
                setQuestion(0);
              })
            }
            className={cn(
              "ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] text-marketing-muted transition-opacity duration-200 hover:text-marketing-ink",
              !changed && "invisible",
            )}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Start over
          </button>
        </div>

        <div className="grid lg:h-[34rem] lg:grid-cols-[19rem_minmax(0,1fr)_16.5rem]">
          <Pointed
            on={area === "screens" || area === "words"}
            className="order-2 border-t border-marketing-hair bg-marketing-mist lg:order-1 lg:overflow-y-auto lg:border-r lg:border-t-0"
          >
            {panels.map((panel, i) => {
              const on = panel.id === shownScreen;
              return (
                <section
                  key={panel.id}
                  className="border-b border-marketing-hair last:border-b-0"
                >
                  <h3>
                    <button
                      type="button"
                      aria-expanded={on}
                      onClick={() => open(panel.id)}
                      className="flex min-h-14 w-full items-center gap-3 px-4 text-left font-body text-sm font-medium"
                    >
                      <span
                        className={cn(
                          "grid size-6 place-items-center rounded-full text-xs transition-colors duration-200",
                          on
                            ? "bg-marketing-ink text-white"
                            : "border border-marketing-hair bg-marketing-paper text-marketing-text",
                        )}
                      >
                        {i + 1}
                      </span>
                      {panel.name}
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "ml-auto size-4 text-marketing-text transition-transform duration-200 motion-reduce:transition-none",
                          on && "rotate-180",
                        )}
                      />
                    </button>
                  </h3>
                  <div
                    className="grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none"
                    style={{ gridTemplateRows: on ? "1fr" : "0fr" }}
                  >
                    <div className="overflow-hidden" inert={!on}>
                      <div className="grid gap-3.5 px-4 pb-5 pt-1">
                        {panel.body}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </Pointed>

          <Pointed
            on={area === "preview"}
            className="order-1 min-h-[24rem] overflow-hidden lg:order-2"
          >
            <div
              className="flex h-full min-h-[24rem] flex-col transition-colors duration-300"
              style={{ backgroundColor: colors.bg, color: colors.font }}
            >
              {shownScreen === "questions" ? (
                <div className="px-6 pt-5 sm:px-10">
                  <div className="h-1 overflow-hidden rounded-full bg-black/10">
                    <div
                      className="h-full origin-left transition-transform duration-300 motion-reduce:transition-none"
                      style={{
                        backgroundColor: colors.button,
                        transform: `scaleX(${(at + 1) / form.questions.length})`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
              <div
                key={`${shownScreen}-${shownScreen === "questions" ? at : ""}`}
                className={cn(
                  "mk-pop my-auto grid gap-4 px-6 py-8 font-body sm:px-10",
                  shownScreen !== "questions" &&
                    "justify-items-center text-center",
                )}
              >
                {shownScreen === "questions" ? (
                  <>
                    <p
                      className="font-medium leading-tight [overflow-wrap:anywhere]"
                      style={{ fontSize: `${1.5 * scale}rem` }}
                    >
                      {form.questions[at] || "Your question"}
                    </p>
                    <div
                      className="border bg-white/70 px-4 py-3 opacity-80"
                      style={{
                        borderColor: colors.button,
                        borderRadius: Math.min(radius, 12),
                        fontSize: `${1 * scale}rem`,
                      }}
                    >
                      Type here...
                    </div>
                  </>
                ) : (
                  <>
                    {shownScreen === "ending" ? (
                      <Check className="size-8" aria-hidden="true" />
                    ) : null}
                    <p
                      className="max-w-[18ch] font-semibold leading-[1.12] tracking-[-0.02em] [overflow-wrap:anywhere]"
                      style={{ fontSize: `${2.125 * scale}rem` }}
                    >
                      {(shownScreen === "landing"
                        ? form.title
                        : form.endTitle) || "Your title"}
                    </p>
                    <p
                      className="max-w-[38ch] leading-normal opacity-80 [overflow-wrap:anywhere]"
                      style={{ fontSize: `${1 * scale}rem` }}
                    >
                      {shownScreen === "landing"
                        ? form.message
                        : form.endMessage}
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={advance}
                  className="mt-1 min-h-11 justify-self-start px-5 font-medium text-white transition-[background-color,border-radius] duration-300 [.justify-items-center>&]:justify-self-center"
                  style={buttonStyle}
                >
                  {shownScreen === "landing"
                    ? form.button || "Start"
                    : shownScreen === "questions"
                      ? "Answer"
                      : "Back to the start"}
                </button>
              </div>
            </div>
          </Pointed>

          <Pointed
            on={area === "design"}
            className="order-3 border-t border-marketing-hair bg-marketing-mist lg:overflow-y-auto lg:border-l lg:border-t-0"
          >
            <div className="grid gap-5 p-4">
              <p className="flex items-center gap-2 font-body text-sm font-medium">
                <Palette
                  className="size-4 text-marketing-text"
                  aria-hidden="true"
                />
                Form design
              </p>
              <fieldset>
                <legend className="font-body text-[0.8125rem] font-medium text-marketing-muted">
                  Theme
                </legend>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5 lg:grid-cols-2">
                  {themes.map((item, i) => (
                    <button
                      key={item.name}
                      type="button"
                      aria-pressed={i === theme}
                      onClick={() => edit(() => setTheme(i))}
                      className={cn(
                        "rounded-lg border bg-marketing-paper p-1.5 text-left font-body text-xs transition-colors duration-150",
                        i === theme
                          ? "border-marketing-ink font-medium"
                          : "border-marketing-hair text-marketing-muted hover:border-marketing-slate",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="mb-1.5 flex h-7 items-center gap-1 rounded px-1.5"
                        style={{ backgroundColor: item.bg }}
                      >
                        <i
                          className="h-1.5 w-5 rounded-full"
                          style={{ backgroundColor: item.font }}
                        />
                        <i
                          className="h-2.5 w-4 rounded-sm"
                          style={{ backgroundColor: item.button }}
                        />
                      </span>
                      {item.name}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Choices
                label="Corners"
                options={corners}
                index={corner}
                onChange={(i) => edit(() => setCorner(i))}
              />
              <Choices
                label="Text size"
                options={sizes}
                index={size}
                onChange={(i) => edit(() => setSize(i))}
              />
            </div>
          </Pointed>
        </div>
      </div>
      <p className="mt-3 font-body text-[0.8125rem] text-marketing-text">
        A small working copy of the editor. The real one has more settings, and
        nothing you type here is sent anywhere.
      </p>
    </div>
  );
}
