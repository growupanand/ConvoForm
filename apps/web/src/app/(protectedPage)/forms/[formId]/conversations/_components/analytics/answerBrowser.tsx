"use client";

import type { QuestionAnswer } from "@convoform/api";
import { Button, Input } from "@convoform/ui";
import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { cn, timeAgo } from "@/lib/utils";
import { api } from "@/trpc/react";
import { filterAnswers, toSearchable } from "./analytics.utils";
import { useAnalyticsPeriod } from "./analyticsPeriod";

/** Rows added each time the end of the list comes near. */
const PAGE_SIZE = 50;
const LOAD_MORE_DISTANCE_PX = 200;
/** Up to this many answers are readable at a glance. */
const MAX_PLAIN_LIST_LENGTH = 5;
/** From this many rows on, the list is always taller than its box. */
const MIN_SCROLLABLE_LENGTH = 8;

type AnswerBrowserProps = {
  formId: string;
  questionId: string;
  /** Names the list for screen readers, for example the question. */
  label: string;
  latestAnswers: QuestionAnswer[];
  totalCount: number;
  renderValue: (value: string) => React.ReactNode;
  /**
   * The text to search in. Leave out for files and media: they have no search,
   * and their previews load only once they scroll into view.
   */
  getSearchText?: (value: string) => string;
  isCompact?: boolean;
};

/**
 * All answers to one question in a scrollable, searchable list. It opens with
 * the latest ones and loads the rest when someone scrolls, searches or asks for
 * all of them.
 */
export function AnswerBrowser({
  formId,
  questionId,
  label,
  latestAnswers,
  totalCount,
  renderValue,
  getSearchText,
  isCompact = false,
}: AnswerBrowserProps) {
  const period = useAnalyticsPeriod();
  const listRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isAllWanted, setIsAllWanted] = useState(false);
  const hasMoreThanLatest = totalCount > latestAnswers.length;

  const allAnswersQuery = api.conversation.questionAnswers.useQuery(
    { formId, questionId, ...period },
    { enabled: isAllWanted && hasMoreThanLatest },
  );
  const answers = allAnswersQuery.data ?? latestAnswers;
  const matches = getSearchText
    ? filterAnswers(answers, search, getSearchText)
    : answers;
  const isSearching = search.trim() !== "";
  const isLoadingAll =
    isAllWanted && hasMoreThanLatest && allAnswersQuery.isPending;
  const shownAnswers = matches.slice(0, visibleCount);
  const isEverythingShown =
    answers.length >= totalCount && shownAnswers.length === matches.length;

  if (totalCount <= MAX_PLAIN_LIST_LENGTH) {
    return (
      <AnswerList
        formId={formId}
        answers={latestAnswers}
        renderValue={renderValue}
      />
    );
  }

  const loadAll = () => setIsAllWanted(true);
  const showAll = () => {
    loadAll();
    setVisibleCount(Number.POSITIVE_INFINITY);
    // The button goes away, so hand the keyboard over to the list.
    listRef.current?.focus();
  };

  const getStatus = () => {
    if (allAnswersQuery.isError) {
      return "Only the latest answers could be loaded.";
    }
    if (isLoadingAll) return `Loading all ${totalCount} answers…`;
    if (isSearching) {
      return `${matches.length} of ${answers.length} answers match`;
    }
    if (!isEverythingShown) {
      return `Showing ${shownAnswers.length} of ${totalCount} answers`;
    }
    return totalCount >= MIN_SCROLLABLE_LENGTH
      ? `Scroll to see all ${totalCount} answers`
      : null;
  };

  return (
    <div className="min-w-0 space-y-3">
      {getSearchText && (
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label={`Search answers to ${label}`}
            placeholder={`Search ${totalCount} answers`}
            className="border-border pl-9"
            value={search}
            onFocus={loadAll}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisibleCount(PAGE_SIZE);
              loadAll();
            }}
          />
        </div>
      )}
      <div
        ref={listRef}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: lets the keyboard scroll the list
        tabIndex={0}
        role="region"
        aria-label={`Answers to ${label}`}
        className={cn(
          "relative overflow-y-auto pr-3 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
          isCompact ? "h-40" : "h-72",
        )}
        onScroll={({ currentTarget: list }) => {
          const distanceToEnd =
            list.scrollHeight - list.scrollTop - list.clientHeight;
          if (distanceToEnd > LOAD_MORE_DISTANCE_PX) return;
          loadAll();
          if (visibleCount < matches.length) {
            setVisibleCount(visibleCount + PAGE_SIZE);
          }
        }}
      >
        <AnswerList
          formId={formId}
          answers={shownAnswers}
          renderValue={
            getSearchText
              ? renderValue
              : (value) => (
                  <RenderInView>{() => renderValue(value)}</RenderInView>
                )
          }
        />
        {isSearching && matches.length === 0 && !isLoadingAll && (
          <p className="text-muted-foreground wrap-anywhere">
            No answer contains “{search.trim()}”.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p role="status" className="text-muted-foreground text-sm">
          {getStatus()}
        </p>
        {allAnswersQuery.isError ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => allAnswersQuery.refetch()}
          >
            Try again
          </Button>
        ) : (
          !isEverythingShown &&
          !isLoadingAll && (
            <Button size="sm" variant="outline" onClick={showAll}>
              {isSearching
                ? `Show all ${matches.length} matches`
                : `Show all ${totalCount} answers`}
            </Button>
          )
        )}
      </div>
    </div>
  );
}

/**
 * Renders its content once it scrolls into view. Each preview needs a request
 * of its own, and a form can have hundreds of files.
 */
function RenderInView({ children }: { children: () => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setIsInView(true);
      observer.disconnect();
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="min-h-10">
      {isInView && children()}
    </div>
  );
}

function AnswerList({
  formId,
  answers,
  renderValue,
}: Pick<AnswerBrowserProps, "formId" | "renderValue"> & {
  answers: QuestionAnswer[];
}) {
  return (
    <ul className="divide-y">
      {answers.map((answer) => (
        <li
          key={answer.conversationId}
          className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0"
        >
          <div className="min-w-0 flex-1 wrap-anywhere">
            {renderValue(answer.value)}
          </div>
          <ResponseLink formId={formId} answer={answer} />
        </li>
      ))}
    </ul>
  );
}

/** Opens the whole response. Shows who answered, or when if that is unknown. */
function ResponseLink({
  formId,
  answer,
}: {
  formId: string;
  answer: QuestionAnswer;
}) {
  const time = timeAgo(answer.startedAt);
  // The answer to "What is your name?" does not need the name twice.
  const isAnswerTheName =
    answer.personName !== null &&
    toSearchable(answer.personName.trim()) ===
      toSearchable(answer.value.trim());

  return (
    <Link
      href={`/forms/${formId}/conversations/${answer.conversationId}`}
      title={
        answer.personName
          ? `Open the response from ${answer.personName}, ${time}`
          : `Open the response from ${time}`
      }
      className="block max-w-2/5 shrink-0 truncate text-muted-foreground text-sm leading-6 underline-offset-4 hover:underline"
    >
      {isAnswerTheName ? time : answer.personName ?? time}
    </Link>
  );
}
