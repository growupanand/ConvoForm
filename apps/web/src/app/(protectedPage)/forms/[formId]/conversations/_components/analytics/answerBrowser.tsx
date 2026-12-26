"use client";

import type { QuestionAnswer } from "@convoform/api";
import { Button, Input } from "@convoform/ui";
import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { timeAgo } from "@/lib/utils";
import { api } from "@/trpc/react";
import { filterAnswers } from "./analytics.utils";

/** Rows added each time the end of the list comes near. */
const PAGE_SIZE = 50;
/** Files and media load one preview per row, so they grow in smaller steps. */
const PREVIEW_PAGE_SIZE = 10;
const LOAD_MORE_DISTANCE_PX = 200;
/** Up to this many answers are readable at a glance. */
const MAX_PLAIN_LIST_LENGTH = 5;

type AnswerBrowserProps = {
  formId: string;
  questionId: string;
  /** Names the list for screen readers, for example the question. */
  label: string;
  latestAnswers: QuestionAnswer[];
  totalCount: number;
  renderValue: (value: string) => React.ReactNode;
  /** The text to search in. Leave out for answers without text. */
  getSearchText?: (value: string) => string;
};

/**
 * All answers to one question in a scrollable, searchable list. It opens with
 * the latest ones and loads the rest when someone scrolls or searches.
 */
export function AnswerBrowser({
  formId,
  questionId,
  label,
  latestAnswers,
  totalCount,
  renderValue,
  getSearchText,
}: AnswerBrowserProps) {
  const pageSize = getSearchText ? PAGE_SIZE : PREVIEW_PAGE_SIZE;
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [isAllWanted, setIsAllWanted] = useState(false);
  const hasMoreThanLatest = totalCount > latestAnswers.length;

  const allAnswersQuery = api.conversation.questionAnswers.useQuery(
    { formId, questionId },
    { enabled: isAllWanted && hasMoreThanLatest },
  );
  const answers = allAnswersQuery.data ?? latestAnswers;
  const matches = getSearchText
    ? filterAnswers(answers, search, getSearchText)
    : answers;
  const isSearching = search.trim() !== "";
  const isLoadingAll =
    isAllWanted && hasMoreThanLatest && allAnswersQuery.isPending;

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
              setVisibleCount(pageSize);
              loadAll();
            }}
          />
        </div>
      )}
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: lets the keyboard scroll the list
        tabIndex={0}
        role="region"
        aria-label={`Answers to ${label}`}
        className="relative h-72 overflow-y-auto pr-3 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        onScroll={({ currentTarget: list }) => {
          const distanceToEnd =
            list.scrollHeight - list.scrollTop - list.clientHeight;
          if (distanceToEnd > LOAD_MORE_DISTANCE_PX) return;
          loadAll();
          if (visibleCount < matches.length) {
            setVisibleCount(visibleCount + pageSize);
          }
        }}
      >
        <AnswerList
          formId={formId}
          answers={matches.slice(0, visibleCount)}
          renderValue={renderValue}
        />
        {isLoadingAll && (
          <p className="py-2 text-muted-foreground text-sm">
            Loading all {totalCount} answers…
          </p>
        )}
        {allAnswersQuery.isError && (
          <p className="flex items-center gap-3 py-2 text-sm">
            Only the latest answers could be loaded.
            <Button
              size="sm"
              variant="outline"
              onClick={() => allAnswersQuery.refetch()}
            >
              Try again
            </Button>
          </p>
        )}
        {isSearching && matches.length === 0 && !isLoadingAll && (
          <p className="text-muted-foreground wrap-anywhere">
            No answer contains “{search.trim()}”.
          </p>
        )}
      </div>
      <p role="status" className="text-muted-foreground text-sm empty:hidden">
        {isSearching
          ? !isLoadingAll &&
            `${matches.length} of ${answers.length} answers match`
          : hasMoreThanLatest && `Scroll to see all ${totalCount} answers`}
      </p>
    </div>
  );
}

export function AnswerList({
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
      {answer.personName ?? time}
    </Link>
  );
}
