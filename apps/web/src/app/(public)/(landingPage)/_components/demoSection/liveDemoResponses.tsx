"use client";

import { ConversationStatusBadge } from "@/components/StatusBadge";
import type { CompanionMood } from "@/components/common/companion/companion";
import { PipNote } from "@/components/marketing/pip";
import { Globe } from "@/components/marketing/scenes/globe";
import { countryCentre } from "@/components/marketing/scenes/globeData";
import { logTried } from "@/components/marketing/visitLog";
import { QueryComponent } from "@/components/queryComponents/queryComponent";
import { useRealtimeRoom } from "@/hooks/useRealtimeRoom";
import { isConversationInProgress } from "@/lib/conversationStatus";
import { cn, formatDuration, timeAgo } from "@/lib/utils";
import { api } from "@/trpc/react";
import {
  registerEventHandler,
  removeEventHandler,
} from "@convoform/websocket-client";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEMO_FORM_ID } from "../constants";
import { ResponsesTableSkeleton } from "./responsesTableSkeleton";

export type DemoFormResponse = {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  finishedAt: Date | null;
  isInProgress: boolean;
  channelType: string | null;
  formFieldResponses: Array<{ fieldValue: string | null }>;
  country: string | null;
  deviceType: string | null;
  os: string | null;
  browser: string | null;
  language: string | null;
};

const languages: Record<string, string> = { en: "English", hi: "Hindi" };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryName(code: string | null) {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return null;
  return countryNames.of(code.toUpperCase()) ?? null;
}

function useDemoFormWebsocket(refetch: () => void) {
  useRealtimeRoom({ type: "demo" });

  useEffect(() => {
    const handleConversationUpdate = () => refetch();

    registerEventHandler("conversation:started", handleConversationUpdate);
    registerEventHandler("conversation:updated", handleConversationUpdate);
    registerEventHandler("conversation:stopped", handleConversationUpdate);

    return () => {
      removeEventHandler("conversation:started", handleConversationUpdate);
      removeEventHandler("conversation:updated", handleConversationUpdate);
      removeEventHandler("conversation:stopped", handleConversationUpdate);
    };
  }, [refetch]);
}

const answeredCount = (response: DemoFormResponse) =>
  response.formFieldResponses.filter((field) => field.fieldValue).length;

/** Visits that ended before the first answer have nothing to show. */
const hasSomethingToShow = (response: DemoFormResponse) =>
  isConversationInProgress(response) ||
  Boolean(response.finishedAt) ||
  answeredCount(response) > 0;

/** Until the first answers name a conversation, it carries a default title. */
const displayName = ({ name }: DemoFormResponse) =>
  !name || name.toLowerCase() === "new conversation" ? "A visitor" : name;

function Detail({ name, value }: { name: string; value: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-marketing-hair-soft py-[0.4375rem] last:border-b-0">
      <dt className="text-marketing-text">{name}</dt>
      <dd
        key={value}
        className="mk-pop min-w-0 truncate font-medium text-marketing-ink"
      >
        {value ?? "Not known"}
      </dd>
    </div>
  );
}

export function DemoResponses({
  responses,
}: { responses: DemoFormResponse[] }) {
  const sorted = useMemo(
    () =>
      responses
        .filter(hasSomethingToShow)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [responses],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [arrived, setArrived] = useState<string | null>(null);
  const known = useRef<Set<string> | null>(null);

  // A response that wasn't there before takes the stage.
  useEffect(() => {
    const newest = sorted.find(
      (response) => known.current && !known.current.has(response.id),
    );
    if (newest) {
      setPicked(newest.id);
      setArrived(newest.id);
    }
    known.current = new Set(sorted.map((response) => response.id));
  }, [sorted]);

  const selected =
    sorted.find((response) => response.id === picked) ??
    // Open on one the globe can point to, not on a visit with no location.
    sorted.find(
      (response) =>
        answeredCount(response) > 0 && countryCentre(response.country),
    ) ??
    sorted[0];
  const places = useMemo(
    () =>
      sorted.flatMap((response) => {
        const centre = countryCentre(response.country);
        return centre ? [centre] : [];
      }),
    [sorted],
  );

  if (!selected) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 p-8">
        <Globe
          places={[]}
          label="A globe with no responses on it yet"
          className="w-64"
        />
        <PipNote>
          No answers here yet. Answer the form and you&apos;ll be the first dot.
        </PipNote>
      </div>
    );
  }

  const country = countryName(selected.country);
  const answered = answeredCount(selected);
  const total = selected.formFieldResponses.length;
  const isNew = selected.id === arrived;
  const finished = Boolean(selected.finishedAt);
  const progress = finished ? 1 : total ? answered / total : 0;

  const mood: CompanionMood = isNew
    ? finished
      ? "happy"
      : selected.isInProgress
        ? "thinking"
        : "idle"
    : "idle";
  const line = isNew
    ? finished
      ? `Done. That's ${total} clean answers${country ? ` from ${country}` : ""}.`
      : answered
        ? `${answered} of ${total} saved. The rest arrive as they're typed.`
        : `Someone just started${country ? ` in ${country}` : ""}. Is that you?`
    : "Answer the form and watch it appear here. Or pick an earlier response.";

  return (
    <div className="flex h-full flex-col font-body">
      <PipNote
        live
        mood={mood}
        className="min-h-[4.25rem] border-b border-marketing-hair-soft px-5 py-3"
      >
        {line}
      </PipNote>
      <div className="grid grid-cols-[minmax(0,13.5rem)_minmax(0,1fr)] items-center gap-5 px-5 py-4 xl:gap-7">
        <Globe
          places={places}
          focus={countryCentre(selected.country)}
          label={
            country
              ? `Globe turned to ${country}, where this response came from`
              : "Globe of recent responses"
          }
          className="w-full"
        />
        <dl className="min-w-0 text-[0.8125rem]">
          <Detail name="Country" value={country} />
          <Detail
            name="Device"
            value={
              selected.channelType?.toLowerCase() === "telegram"
                ? "Telegram"
                : [
                    selected.deviceType
                      ? selected.deviceType.charAt(0).toUpperCase() +
                        selected.deviceType.slice(1)
                      : selected.os
                        ? "Desktop"
                        : null,
                    selected.os,
                  ]
                    .filter(Boolean)
                    .join(", ") || null
            }
          />
          <Detail name="Browser" value={selected.browser} />
          <Detail
            name="Language"
            value={languages[selected.language ?? "en"] ?? selected.language}
          />
          <Detail
            name="Time taken"
            value={formatDuration(
              new Date(selected.finishedAt ?? selected.updatedAt).getTime() -
                new Date(selected.createdAt).getTime(),
              true,
            )}
          />
          <div className="pt-2.5">
            <dt className="sr-only">Progress</dt>
            <dd>
              <span className="flex justify-between text-marketing-text">
                <span>Answered</span>
                <span className="font-medium tabular-nums text-marketing-ink">
                  {finished ? total : answered} of {total}
                </span>
              </span>
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-marketing-hair">
                <span
                  className="block h-full origin-left bg-marketing-blue-600 transition-transform duration-500 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${progress})` }}
                />
              </span>
            </dd>
          </div>
        </dl>
      </div>

      <ul
        aria-label="Recent responses"
        className="min-h-0 flex-1 overflow-y-auto border-t border-marketing-hair"
      >
        {sorted.map((response) => {
          const on = response.id === selected.id;
          const where = countryName(response.country);
          return (
            <motion.li
              key={response.id}
              layout="position"
              className="border-b border-marketing-hair-soft"
            >
              <button
                type="button"
                aria-pressed={on}
                onClick={() => {
                  logTried("Live responses");
                  setPicked(response.id);
                  setArrived(null);
                }}
                className={cn(
                  "relative grid w-full grid-cols-[minmax(0,1fr)_auto_6.25rem] items-center gap-3 px-5 py-2.5 text-left text-sm transition-colors duration-150",
                  on
                    ? "bg-marketing-answer-soft before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-marketing-blue-600"
                    : "hover:bg-marketing-mist",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-marketing-ink">
                    {displayName(response)}
                  </span>
                  <span className="block truncate text-[0.8125rem] text-marketing-text">
                    {where ?? "Location not known"}
                  </span>
                </span>
                <ConversationStatusBadge conversation={response} />
                <span className="whitespace-nowrap text-right text-[0.8125rem] text-marketing-text">
                  {timeAgo(response.createdAt)}
                </span>
              </button>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

export function LiveDemoResponses() {
  const query = api.conversation.getDemoFormResponses.useQuery(
    { formId: DEMO_FORM_ID },
    { refetchInterval: 30000 },
  );

  useDemoFormWebsocket(query.refetch);

  return (
    <QueryComponent query={query} loadingComponent={<ResponsesTableSkeleton />}>
      {(data) => <DemoResponses responses={data ?? []} />}
    </QueryComponent>
  );
}
