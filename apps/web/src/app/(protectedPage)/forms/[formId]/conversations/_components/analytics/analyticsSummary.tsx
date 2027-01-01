import type { FormAnalytics, PeriodTotals } from "@convoform/api";

import { PopInNumber } from "@/components/common/popInNumber";
import { cn, formatDuration, timeAgo } from "@/lib/utils";
import { Card } from "@convoform/ui";
import { getPercentage, pluralize } from "./analytics.utils";
import { RANGE_LABELS } from "./timeline.utils";

type Metric = { label: string; value: string; note: string };

export function AnalyticsSummary({ analytics }: { analytics: FormAnalytics }) {
  const { hasFewRespondents } = analytics;
  const metrics = hasFewRespondents
    ? getFewRespondentsMetrics(analytics)
    : getMetrics(analytics);

  return (
    <Card noShadow>
      <dl className="grid grid-cols-2 @3xl:grid-cols-4 @max-3xl:[&>*:nth-child(n+3)]:border-t [&>*:nth-child(even)]:border-l @3xl:[&>*:nth-child(3)]:border-l">
        {metrics.map((metric) => (
          <div key={metric.label} className="min-w-0 p-4 sm:px-5">
            <dt className="text-sm">{metric.label}</dt>
            <dd className="my-1 font-semibold text-2xl tracking-tight sm:text-3xl">
              <PopInNumber value={metric.value} />
            </dd>
            <dd
              className={cn(
                "text-muted-foreground text-sm",
                // Room for the comparison in two lines, so that no period
                // makes the card taller.
                !hasFewRespondents && "min-h-10",
              )}
            >
              {metric.note}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function getMetrics(analytics: FormAnalytics): Metric[] {
  const { respondentCount, finishedCount, leftWithoutAnswerCount } = analytics;

  return [
    {
      label: "Finished",
      value: String(finishedCount),
      note:
        compare(analytics, ({ finishedCount }) => String(finishedCount)) ??
        "submitted the form",
    },
    {
      label: "Finish rate",
      value:
        respondentCount > 0
          ? `${getPercentage(finishedCount, respondentCount)}%`
          : "–",
      note:
        compare(
          analytics,
          ({ finishedCount, respondentCount }) =>
            `${getPercentage(finishedCount, respondentCount)}%`,
        ) ?? `of ${respondentCount} people who started`,
    },
    {
      label: "Usual time to finish",
      value:
        analytics.medianFinishTimeMs === null
          ? "–"
          : formatDuration(analytics.medianFinishTimeMs, true),
      note:
        compare(analytics, ({ medianFinishTimeMs }) =>
          medianFinishTimeMs === null
            ? "Nobody finished"
            : formatDuration(medianFinishTimeMs, true),
        ) ??
        (analytics.medianFinishTimeMs === null
          ? "Nobody has finished yet"
          : "Half were faster, half slower"),
    },
    {
      label: "Left without answering",
      value: String(leftWithoutAnswerCount),
      note: [
        `${getPercentage(leftWithoutAnswerCount, respondentCount)}% of people who started`,
        compare(
          analytics,
          ({ leftWithoutAnswerCount, respondentCount }) =>
            `${getPercentage(leftWithoutAnswerCount, respondentCount)}%`,
        ),
      ]
        .filter(Boolean)
        .join(", "),
    },
  ];
}

/** "19% in the 30 days before". Null for all time, which has no "before". */
function compare(
  { previous, range }: FormAnalytics,
  format: (previous: PeriodTotals) => string,
) {
  if (!previous) return null;
  const before = `in the ${RANGE_LABELS[range]} before`;
  return previous.respondentCount > 0
    ? `${format(previous)} ${before}`
    : `No responses ${before}`;
}

function describeNobodyFinished({ range }: FormAnalytics) {
  return range === "all" ? "Nobody has finished yet" : "Nobody finished";
}

/** Percentages of a handful of people would only mislead. */
function getFewRespondentsMetrics(analytics: FormAnalytics): Metric[] {
  const { respondentCount, finishedCount, medianFinishTimeMs } = analytics;
  const questionCount = analytics.questions.filter(
    (question) => !question.isRemoved,
  ).length;

  return [
    {
      label: "Started",
      value: String(respondentCount),
      note: analytics.lastStartedAt
        ? `Last one ${timeAgo(analytics.lastStartedAt)}`
        : analytics.range === "all"
          ? "Nobody yet"
          : "Nobody in this period",
    },
    {
      label: "Finished",
      value: String(finishedCount),
      note:
        medianFinishTimeMs === null
          ? describeNobodyFinished(analytics)
          : finishedCount === 1
            ? `Took ${formatDuration(medianFinishTimeMs, true)}`
            : finishedCount === 2
              ? // The middle of two times is a time nobody took.
                `of ${respondentCount} people`
              : `Usually in ${formatDuration(medianFinishTimeMs, true)}`,
    },
    {
      label: "Furthest anyone got",
      value: `${analytics.mostAnswersByOnePerson} of ${questionCount}`,
      note: "questions answered",
    },
    {
      label: "Left without answering",
      value: String(analytics.leftWithoutAnswerCount),
      note: `of ${pluralize(respondentCount, "person", "people")}`,
    },
  ];
}
