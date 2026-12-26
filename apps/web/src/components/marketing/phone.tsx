import { cn } from "@/lib/utils";
import {
  CalendarDays,
  Camera,
  Check,
  Minus,
  Plus,
  RotateCcw,
  Star,
  Upload,
  Video,
} from "lucide-react";
import type { ReactNode } from "react";

export type PhoneScreen =
  | "budget"
  | "space"
  | "num"
  | "date"
  | "rating"
  | "video"
  | "photo"
  | "file"
  | "refs"
  | "hi"
  | "hiq";

const button =
  "flex h-9 items-center justify-center gap-1.5 rounded-md bg-marketing-ink text-[0.75rem] font-medium text-white";

function Choices({ items, picked }: { items: string[]; picked?: number }) {
  return (
    <div className="grid gap-1.5">
      {items.map((item, i) => (
        <span
          key={item}
          className={cn(
            "flex h-9 items-center justify-between rounded-md border px-3 text-[0.75rem]",
            i === picked
              ? "border-marketing-blue-600 bg-marketing-answer-soft font-medium"
              : "border-marketing-hair",
          )}
        >
          {item}
          {i === picked ? (
            <Check className="size-3.5 text-marketing-blue-600" />
          ) : null}
        </span>
      ))}
    </div>
  );
}

function Calendar() {
  return (
    <div className="rounded-md border border-marketing-hair p-2">
      <p className="flex items-center justify-center gap-1.5 text-[0.6875rem] font-medium">
        <CalendarDays className="size-3" /> March 2027
      </p>
      <div className="mt-1.5 grid grid-cols-7 text-center text-[0.625rem] tabular-nums leading-[1.9]">
        {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
          <span
            key={day}
            className={cn(
              "text-marketing-muted",
              day === 1 && "rounded bg-marketing-blue-600 text-white",
            )}
          >
            {day}
          </span>
        ))}
      </div>
    </div>
  );
}

type Screen = {
  field?: string;
  ask: string;
  progress: number;
  input: ReactNode;
};

const screens: Record<PhoneScreen, Screen> = {
  budget: {
    field: "Budget",
    ask: "What's your yearly budget? A range is fine.",
    progress: 0.55,
    input: (
      <>
        <span className="mk-caret block h-14 rounded-md border border-marketing-blue-600 p-2.5 text-[0.75rem]">
          around 20
        </span>
        <span className={button}>Answer</span>
      </>
    ),
  },
  space: {
    field: "Team",
    ask: "Which team is this for?",
    progress: 0.3,
    input: (
      <Choices items={["Sales", "Support", "HR", "Operations"]} picked={2} />
    ),
  },
  num: {
    field: "Team size",
    ask: "How many people will use it?",
    progress: 0.45,
    input: (
      <>
        <span className="flex items-center justify-between rounded-md border border-marketing-hair p-1.5">
          <Minus className="m-1.5 size-3.5 text-marketing-text" />
          <span className="text-2xl font-semibold tabular-nums">120</span>
          <Plus className="m-1.5 size-3.5 text-marketing-text" />
        </span>
        <span className={button}>Answer</span>
      </>
    ),
  },
  date: {
    field: "Go live",
    ask: "When do you want to start?",
    progress: 0.7,
    input: <Calendar />,
  },
  rating: {
    field: "Overall rating",
    ask: "How was your visit today?",
    progress: 0.2,
    input: (
      <div>
        <div className="flex justify-between">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              strokeWidth={1.5}
              className={cn(
                "size-6",
                n < 5
                  ? "fill-marketing-blue-600 text-marketing-blue-600"
                  : "text-marketing-slate",
              )}
            />
          ))}
        </div>
        <p className="mt-2 flex justify-between text-[0.6875rem] text-marketing-text">
          <span>Poor</span>
          <span>Excellent</span>
        </p>
      </div>
    ),
  },
  video: {
    field: "Introduction",
    ask: "Tell us about yourself in a minute.",
    progress: 0.85,
    input: (
      <>
        <span className="grid h-24 place-items-center rounded-md bg-[#1b2130] text-white">
          <Video className="size-6" strokeWidth={1.5} />
        </span>
        <span className={button}>Record video</span>
      </>
    ),
  },
  photo: {
    field: "Photo of the site",
    ask: "Can you take a photo of the damage?",
    progress: 0.6,
    input: (
      <>
        <span className="grid h-24 place-items-center rounded-md border border-marketing-hair bg-marketing-mist text-marketing-text">
          <Camera className="size-6" strokeWidth={1.5} />
        </span>
        <span className={button}>Take a photo</span>
      </>
    ),
  },
  file: {
    field: "Résumé",
    ask: "Please attach your résumé.",
    progress: 0.9,
    input: (
      <>
        <span className="grid h-24 place-items-center content-center gap-1.5 rounded-md border border-dashed border-marketing-slate text-center text-[0.6875rem] text-marketing-text">
          <Upload className="size-5" strokeWidth={1.5} />
          PDF or JPG, up to 5 MB
        </span>
        <span className={button}>Upload file</span>
      </>
    ),
  },
  refs: {
    field: "References, 2 of 4",
    ask: "Who can we call for a reference?",
    progress: 0.8,
    input: (
      <>
        {["Joseph Mathew", "+91 98470 12345"].map((value) => (
          <span
            key={value}
            className="flex h-9 items-center rounded-md border border-marketing-hair px-3 text-[0.75rem]"
          >
            {value}
          </span>
        ))}
        <span className={button}>Save entry</span>
      </>
    ),
  },
  hi: {
    ask: "अपनी टीम के साथ इसे देखिए",
    progress: 0,
    input: <span className={button}>शुरू करें</span>,
  },
  hiq: {
    field: "टीम",
    ask: "नमस्ते प्रिया! यह किस टीम के लिए है?",
    progress: 0.3,
    input: <Choices items={["बिक्री", "सहायता", "एचआर", "संचालन"]} />,
  },
};

/** One question of a form as it looks on a phone, drawn with sample data. */
export function Phone({
  screen,
  alt,
  className,
}: { screen: PhoneScreen; alt: string; className?: string }) {
  const { field, ask, progress, input } = screens[screen];

  return (
    <div
      role="img"
      aria-label={alt}
      lang={screen.startsWith("hi") ? "hi" : undefined}
      className={cn(
        "flex aspect-[10/18.5] w-full flex-col overflow-hidden rounded-[1.75rem] border-[5px] border-[#1b2130] bg-marketing-paper px-3.5 pb-5 pt-5 font-body text-marketing-ink",
        className,
      )}
    >
      {progress ? (
        <span className="flex items-center gap-2.5 text-marketing-text">
          <RotateCcw className="size-3" />
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-marketing-hair">
            <span
              className="block h-full bg-marketing-ink"
              style={{ width: `${progress * 100}%` }}
            />
          </span>
        </span>
      ) : null}
      <span className={cn(progress ? "mt-6" : "my-auto text-center")}>
        {field ? (
          <span className="block text-[0.6875rem] text-marketing-text">
            {field}
          </span>
        ) : null}
        <span className="mt-1 block text-[0.9375rem] font-medium leading-[1.3]">
          {ask}
        </span>
      </span>
      <span className="mt-auto grid gap-2">{input}</span>
    </div>
  );
}
