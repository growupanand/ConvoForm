import type { FormAnalytics } from "@convoform/api";

import { PopInNumber } from "@/components/common/popInNumber";
import { formatDuration, timeAgo } from "@/lib/utils";
import { Card } from "@convoform/ui";
import { getPercentage, pluralize } from "./analytics.utils";

type Metric = { label: string; value: string; note: string };

export function AnalyticsSummary({ analytics }: { analytics: FormAnalytics }) {
  const metrics = analytics.people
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
            <dd className="text-muted-foreground text-sm">{metric.note}</dd>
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
      note: "answered every question",
    },
    {
      label: "Finish rate",
      value: `${getPercentage(finishedCount, respondentCount)}%`,
      note: `of ${respondentCount} people who started`,
    },
    {
      label: "Usual time to finish",
      value:
        analytics.medianFinishTimeMs === null
          ? "–"
          : formatDuration(analytics.medianFinishTimeMs, true),
      note:
        analytics.medianFinishTimeMs === null
          ? "Nobody has finished yet"
          : "Half were faster, half slower",
    },
    {
      label: "Left without answering",
      value: String(leftWithoutAnswerCount),
      note: `${getPercentage(leftWithoutAnswerCount, respondentCount)}% of people who started`,
    },
  ];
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
        : "Nobody yet",
    },
    {
      label: "Finished",
      value: String(finishedCount),
      note:
        medianFinishTimeMs === null
          ? "Nobody has finished yet"
          : finishedCount === 1
            ? `Took ${formatDuration(medianFinishTimeMs, true)}`
            : finishedCount === 2
              ? // The middle of two times is a time nobody took.
                `of ${respondentCount} people`
              : `Usually in ${formatDuration(medianFinishTimeMs, true)}`,
    },
    {
      label: "Furthest anyone got",
      value: `${Math.min(analytics.mostAnswersByOnePerson, questionCount)} of ${questionCount}`,
      note: "questions answered",
    },
    {
      label: "Left without answering",
      value: String(analytics.leftWithoutAnswerCount),
      note: `of ${pluralize(respondentCount, "person", "people")}`,
    },
  ];
}
