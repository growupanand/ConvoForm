import type {
  LatestAnswer,
  QuestionAnalytics,
  QuestionSummary,
} from "@convoform/api";
import { MIN_ANSWERS_FOR_CHART } from "@convoform/common";
import {
  formatNumberWithAffixes,
  getRepeatableGroupResponseEntries,
} from "@convoform/db/src/schema";
import Link from "next/link";

import { FileDisplay } from "@/components/fileDisplay";
import { cn, formatDate, formatDateTime, timeAgo } from "@/lib/utils";
import { Card } from "@convoform/ui";
import { getQuestionAnchor, groupDates, pluralize } from "./analytics.utils";
import { BarList, ColumnChart } from "./chartParts";
import { RemovedBadge } from "./dropOffTable";
import { QuestionTypeIcon } from "./questionTypeIcon";

const LATEST_ANSWERS_COUNT = 3;

type Props = {
  formId: string;
  question: QuestionAnalytics;
  /** Lists more answers when a form has too few to summarize. */
  hasFewRespondents: boolean;
};

export function QuestionCard({ formId, question, hasFewRespondents }: Props) {
  const { summary, answeredCount, followUpCount } = question;
  const isWide =
    summary.type === "group" ||
    (summary.type === "text" && summary.isParagraph);

  return (
    <Card
      noShadow
      id={getQuestionAnchor(question.id)}
      className={cn(
        "flex min-w-0 scroll-mt-24 flex-col gap-4 p-4 sm:px-5",
        isWide && "@3xl:col-span-2",
      )}
    >
      <div>
        <h4 className="flex items-center gap-2 font-medium">
          <QuestionTypeIcon inputType={question.inputType} />
          <span className="wrap-anywhere">{question.fieldName}</span>
          {question.isRemoved && <RemovedBadge />}
        </h4>
        <p className="pl-6 text-muted-foreground text-sm">
          {pluralize(answeredCount, "answer")}
          {followUpCount > 0 &&
            `, ${followUpCount} needed a follow-up question`}
        </p>
      </div>
      <SummaryContent
        formId={formId}
        question={question}
        summary={summary}
        hasFewRespondents={hasFewRespondents}
      />
    </Card>
  );
}

function SummaryContent({
  formId,
  question,
  summary,
  hasFewRespondents,
}: Props & { summary: QuestionSummary }) {
  const latest = question.latestAnswers;
  const isTooFewForChart = question.answeredCount < MIN_ANSWERS_FOR_CHART;
  const textLimit = hasFewRespondents ? latest.length : LATEST_ANSWERS_COUNT;

  switch (summary.type) {
    case "text":
      return (
        <>
          <AnswerList
            formId={formId}
            answers={latest.slice(0, textLimit)}
            renderValue={(value) => (
              <span className="line-clamp-4 whitespace-pre-line">{value}</span>
            )}
          />
          <SeeAllLink
            formId={formId}
            shownCount={textLimit}
            totalCount={question.answeredCount}
            noun="answers"
          />
        </>
      );
    case "choice":
      return (
        <>
          <BarList
            fullCount={question.answeredCount}
            rows={
              summary.other
                ? [
                    ...summary.options,
                    { label: summary.other.label, count: summary.other.count },
                  ]
                : summary.options
            }
          />
          {summary.allowMultiple && (
            <Note>People could pick more than one.</Note>
          )}
          {summary.other && summary.other.latest.length > 0 && (
            <Note>
              {summary.other.label}:{" "}
              {summary.other.latest.map((text) => `“${text}”`).join(", ")}
              {summary.other.count > summary.other.latest.length &&
                ` and ${summary.other.count - summary.other.latest.length} more`}
            </Note>
          )}
        </>
      );
    case "number": {
      const format = (value: number | string) =>
        formatNumberWithAffixes(value, summary);
      if (!summary.stats || isTooFewForChart) {
        return (
          <AnswerList formId={formId} answers={latest} renderValue={format} />
        );
      }
      const { stats } = summary;
      return (
        <>
          <Figure value={format(stats.median)} label="median">
            {stats.min === stats.max
              ? "Everyone gave the same number"
              : `Half are between ${format(stats.lowerQuartile)} and ${format(stats.upperQuartile)}`}
          </Figure>
          {stats.bins.length > 0 && (
            <ColumnChart
              columns={stats.bins.map((bin) => ({
                label:
                  bin.from === bin.to
                    ? formatCompact(bin.from)
                    : `${formatCompact(bin.from)}–${formatCompact(bin.to)}`,
                count: bin.count,
              }))}
            />
          )}
          {stats.min !== stats.max && (
            <Note>
              Lowest {format(stats.min)}, highest {format(stats.max)}
            </Note>
          )}
        </>
      );
    }
    case "date": {
      const format = (value: string | number) =>
        summary.includeTime ? formatDateTime(value) : formatDate(value);
      const grouped = groupDates(summary.values);
      if (!grouped || isTooFewForChart) {
        return (
          <AnswerList
            formId={formId}
            answers={latest}
            renderValue={(value) =>
              Number.isNaN(new Date(value).getTime()) ? value : format(value)
            }
          />
        );
      }
      return (
        <>
          <ColumnChart columns={grouped.groups} />
          <Note>
            Earliest {formatDate(grouped.earliest.getTime())}, latest{" "}
            {formatDate(grouped.latest.getTime())}
          </Note>
        </>
      );
    }
    case "rating":
      if (summary.average === null || isTooFewForChart) {
        return (
          <AnswerList
            formId={formId}
            answers={latest}
            renderValue={(value) => `${value} out of ${summary.maxRating}`}
          />
        );
      }
      return (
        <>
          <Figure
            value={summary.average.toFixed(1)}
            label={`out of ${summary.maxRating} on average`}
          />
          <BarList
            rows={summary.distribution
              .map(({ rating, count }) => ({
                label: getRatingLabel(rating, summary),
                count,
              }))
              .reverse()}
          />
        </>
      );
    case "file":
      return (
        <>
          {!isTooFewForChart && <BarList rows={summary.fileTypes} />}
          <AnswerList
            formId={formId}
            answers={latest.slice(0, LATEST_ANSWERS_COUNT)}
            renderValue={(value) => (
              <FileDisplay fileId={value} kind="document" />
            )}
          />
          <Note>
            Files are deleted after 30 days.
            {summary.expiringSoonCount > 0 && (
              <strong className="font-medium text-foreground">
                {" "}
                {pluralize(summary.expiringSoonCount, "file")} will be deleted
                in the next 7 days.
              </strong>
            )}
            {summary.unavailableCount > 0 &&
              ` ${pluralize(summary.unavailableCount, "file")} already deleted.`}
          </Note>
          <SeeAllLink
            formId={formId}
            shownCount={LATEST_ANSWERS_COUNT}
            totalCount={question.answeredCount}
            noun="files"
          />
        </>
      );
    case "media":
      return (
        <>
          <AnswerList
            formId={formId}
            answers={latest.slice(0, LATEST_ANSWERS_COUNT)}
            renderValue={(value) => (
              <FileDisplay
                fileId={value}
                kind={summary.kind}
                display="thumbnail"
              />
            )}
          />
          <SeeAllLink
            formId={formId}
            shownCount={LATEST_ANSWERS_COUNT}
            totalCount={question.answeredCount}
            noun={`${summary.kind}s`}
          />
        </>
      );
    case "group":
      return (
        <>
          <Figure
            value={String(summary.totalEntries)}
            label={`${summary.totalEntries === 1 ? "entry" : "entries"} from ${pluralize(question.answeredCount, "person", "people")}`}
          />
          <div
            className={cn(
              "grid gap-x-10 gap-y-4",
              !isTooFewForChart && "@3xl:grid-cols-2",
            )}
          >
            {!isTooFewForChart && (
              <BarList
                rows={summary.distribution.map(({ entries, count }) => ({
                  label: pluralize(entries, "entry", "entries"),
                  count,
                }))}
              />
            )}
            <AnswerList
              formId={formId}
              answers={latest.slice(0, LATEST_ANSWERS_COUNT)}
              renderValue={(value) => <GroupEntries value={value} />}
            />
          </div>
          <SeeAllLink
            formId={formId}
            shownCount={LATEST_ANSWERS_COUNT}
            totalCount={question.answeredCount}
            noun="answers"
          />
        </>
      );
  }
}

function AnswerList({
  formId,
  answers,
  renderValue,
}: {
  formId: string;
  answers: LatestAnswer[];
  renderValue: (value: string) => React.ReactNode;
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
          <PersonLink formId={formId} answer={answer} className="max-w-2/5" />
        </li>
      ))}
    </ul>
  );
}

function PersonLink({
  formId,
  answer,
  className,
}: {
  formId: string;
  answer: LatestAnswer;
  className?: string;
}) {
  return (
    <Link
      href={`/forms/${formId}/conversations/${answer.conversationId}`}
      title={`${answer.personName}, ${timeAgo(answer.startedAt)}`}
      className={cn(
        "block shrink-0 truncate text-muted-foreground text-sm leading-6 underline-offset-4 hover:underline",
        className,
      )}
    >
      {answer.personName}
    </Link>
  );
}

function GroupEntries({ value }: { value: string }) {
  const entries =
    getRepeatableGroupResponseEntries(value, {
      inputType: "repeatableGroup",
    }) ?? [];

  return (
    <ul>
      {entries.map((entry, index) => (
        // Entries have no id and never change order.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        <li key={index}>
          {Object.values(entry)
            .filter((childValue) => childValue !== null && childValue !== "")
            .join(", ")}
        </li>
      ))}
    </ul>
  );
}

function Figure({
  value,
  label,
  children,
}: {
  value: string;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
      <span>
        <strong className="font-semibold text-2xl tracking-tight">
          {value}
        </strong>{" "}
        {label}
      </span>
      {children && <span className="text-muted-foreground">{children}</span>}
    </p>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground text-sm wrap-anywhere">{children}</p>
  );
}

function SeeAllLink({
  formId,
  shownCount,
  totalCount,
  noun,
}: {
  formId: string;
  shownCount: number;
  totalCount: number;
  noun: string;
}) {
  if (totalCount <= shownCount) return null;

  return (
    <Link
      href={`/forms/${formId}/conversations/table`}
      className="self-start font-medium text-sm underline decoration-border underline-offset-4 hover:decoration-current"
    >
      See all {totalCount} {noun} in the table
    </Link>
  );
}

function getRatingLabel(
  rating: number,
  {
    maxRating,
    lowLabel,
    highLabel,
  }: Extract<QuestionSummary, { type: "rating" }>,
) {
  if (rating === 1 && lowLabel) return `1, ${lowLabel}`;
  if (rating === maxRating && highLabel) return `${rating}, ${highLabel}`;
  return String(rating);
}

const compactNumber = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});

function formatCompact(value: number) {
  return compactNumber.format(value);
}
