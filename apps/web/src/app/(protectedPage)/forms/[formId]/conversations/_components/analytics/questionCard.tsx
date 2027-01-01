import type { QuestionAnalytics, QuestionSummary } from "@convoform/api";
import { MIN_ANSWERS_FOR_CHART } from "@convoform/common";
import {
  formatNumberWithAffixes,
  parseRepeatableGroupStoredValue,
} from "@convoform/db/src/schema";

import { FileDisplay } from "@/components/fileDisplay";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { Card } from "@convoform/ui";
import { getQuestionAnchor, groupDates, pluralize } from "./analytics.utils";
import { AnswerBrowser } from "./answerBrowser";
import { BarList, ColumnChart } from "./chartParts";
import { RemovedBadge } from "./dropOffTable";
import { QuestionTypeIcon } from "./questionTypeIcon";

type Props = {
  formId: string;
  question: QuestionAnalytics;
  /** A lower list, for answers that are looked up rather than read. */
  isCompact: boolean;
};

export function QuestionCard({
  isWide,
  ...props
}: Props & { isWide: boolean }) {
  const { question } = props;
  const { answeredCount, followUpCount } = question;
  return (
    <Card
      noShadow
      id={getQuestionAnchor(question.id)}
      // Receives the focus from the table above.
      tabIndex={-1}
      className={cn(
        "flex min-w-0 scroll-mt-4 flex-col gap-4 p-4 sm:px-5",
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
      <SummaryContent {...props} />
    </Card>
  );
}

function SummaryContent({ formId, question, isCompact }: Props) {
  const { summary } = question;
  const isTooFewForChart = question.answeredCount < MIN_ANSWERS_FOR_CHART;
  const browserProps = {
    formId,
    questionId: question.id,
    label: question.fieldName,
    latestAnswers: question.latestAnswers,
    totalCount: question.answeredCount,
    isCompact,
  };

  switch (summary.type) {
    case "text":
      return (
        <AnswerBrowser
          {...browserProps}
          renderValue={(value) => (
            <span className="whitespace-pre-line">{value}</span>
          )}
          getSearchText={(value) => value}
        />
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
          {summary.other && summary.other.count > 0 && (
            <div className="space-y-2 border-t pt-3">
              <h5 className="font-medium text-sm">{summary.other.label}</h5>
              <AnswerBrowser
                {...browserProps}
                label={`${question.fieldName}, ${summary.other.label}`}
                latestAnswers={summary.other.latest}
                totalCount={summary.other.count}
                renderValue={(value) => value}
                getSearchText={(value) => value}
              />
            </div>
          )}
        </>
      );
    case "number": {
      const format = (value: number | string) =>
        formatNumberWithAffixes(value, summary);
      if (!summary.stats || isTooFewForChart) {
        return (
          <AnswerBrowser
            {...browserProps}
            renderValue={format}
            getSearchText={format}
          />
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
      const formatAnswer = (value: string) =>
        Number.isNaN(new Date(value).getTime()) ? value : format(value);
      const grouped = groupDates(summary.values);
      if (!grouped || isTooFewForChart) {
        return (
          <AnswerBrowser
            {...browserProps}
            renderValue={formatAnswer}
            getSearchText={formatAnswer}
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
    case "rating": {
      const format = (value: string) => `${value} out of ${summary.maxRating}`;
      if (summary.average === null || isTooFewForChart) {
        return (
          <AnswerBrowser
            {...browserProps}
            renderValue={format}
            getSearchText={format}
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
    }
    case "file":
      return (
        <>
          {!isTooFewForChart && <BarList rows={summary.fileTypes} />}
          <AnswerBrowser
            {...browserProps}
            renderValue={(value) => (
              <FileDisplay fileId={value} kind="document" />
            )}
          />
          <Note>
            Files can be opened for 30 days.
            {summary.expiringSoonCount > 0 && (
              <strong className="font-medium text-foreground">
                {" "}
                {pluralize(summary.expiringSoonCount, "file")} will expire in
                the next 7 days.
              </strong>
            )}
            {summary.unavailableCount > 0 &&
              ` ${pluralize(summary.unavailableCount, "file")} no longer available.`}
          </Note>
        </>
      );
    case "media":
      return (
        <AnswerBrowser
          {...browserProps}
          renderValue={(value) => (
            <FileDisplay
              fileId={value}
              kind={summary.kind}
              display="thumbnail"
            />
          )}
        />
      );
    case "group": {
      const answers = (
        <AnswerBrowser
          {...browserProps}
          renderValue={(value) => (
            <ul>
              {getGroupEntries(value).map((entry, index) => (
                // Entries have no id and never change order.
                // biome-ignore lint/suspicious/noArrayIndexKey: see above
                <li key={index}>{entry}</li>
              ))}
            </ul>
          )}
          getSearchText={(value) => getGroupEntries(value).join("\n")}
        />
      );
      const peopleCount = summary.distribution.reduce(
        (sum, { count }) => sum + count,
        0,
      );
      if (peopleCount === 0) return answers;

      const hasChart = peopleCount >= MIN_ANSWERS_FOR_CHART;
      return (
        <>
          <Figure
            value={String(summary.totalEntries)}
            label={`${summary.totalEntries === 1 ? "entry" : "entries"} from ${pluralize(peopleCount, "person", "people")}`}
          />
          <div
            className={cn(
              "grid gap-x-10 gap-y-4",
              hasChart && "@3xl:grid-cols-2",
            )}
          >
            {hasChart && (
              <BarList
                rows={summary.distribution.map(({ entries, count }) => ({
                  label: pluralize(entries, "entry", "entries"),
                  count,
                }))}
              />
            )}
            {answers}
          </div>
        </>
      );
    }
  }
}

/**
 * One line per entry of a repeatable group answer. Answers from before the
 * question became a group are plain text and stay as they are.
 */
function getGroupEntries(value: string): string[] {
  const entries = parseRepeatableGroupStoredValue(value);
  if (!entries) return [value];

  return entries.map((entry) =>
    Object.values(entry)
      .filter((childValue) => childValue !== null && childValue !== "")
      .join(", "),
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
