import type { FormAnalytics } from "@convoform/api";

import { cn } from "@/lib/utils";
import { Badge, Card } from "@convoform/ui";
import {
  describeDropOff,
  getPercentage,
  getQuestionAnchor,
  pluralize,
} from "./analytics.utils";
import { AnalyticsSection, NothingInPeriod } from "./analyticsSection";
import { CHART_COLORS, ChartLegend } from "./chartParts";
import { QuestionTypeIcon } from "./questionTypeIcon";

export function DropOffTable({ analytics }: { analytics: FormAnalytics }) {
  const { questions, respondentCount, leftAfterLastQuestionCount } = analytics;
  if (respondentCount === 0) {
    return <NothingInPeriod title="Where people stop" />;
  }

  const current = questions.filter(({ isRemoved }) => !isRemoved);
  const removed = questions.filter(({ isRemoved }) => isRemoved);

  return (
    <AnalyticsSection
      title="Where people stop"
      description={describeDropOff(current)}
      aside={<ChartLegend colors={["answered", "leftHere"]} />}
    >
      <Card noShadow className="p-4 sm:px-5">
        <QuestionRows questions={current} respondentCount={respondentCount} />
        {leftAfterLastQuestionCount > 0 && (
          <p className="border-t pt-3 text-muted-foreground text-sm">
            {pluralize(leftAfterLastQuestionCount, "person", "people")} answered
            every question but left before the form was finished.
          </p>
        )}
        {removed.length > 0 && (
          <details className="border-t pt-3">
            <summary className="w-fit cursor-pointer text-sm underline-offset-4 hover:underline">
              Removed questions ({removed.length})
            </summary>
            <p className="py-3 text-muted-foreground text-sm">
              Older responses answered these, so they may have skipped questions
              that you added later.
            </p>
            <QuestionRows
              questions={removed}
              respondentCount={respondentCount}
            />
          </details>
        )}
      </Card>
    </AnalyticsSection>
  );
}

function QuestionRows({
  questions,
  respondentCount,
}: Pick<FormAnalytics, "questions" | "respondentCount">) {
  const mostLeft = Math.max(
    ...questions.map((question) => question.leftHereCount),
  );

  return (
    <table className="w-full">
      <thead>
        <tr className="text-left text-muted-foreground text-sm [&>th]:pb-2 [&>th]:font-normal">
          <th scope="col" className="w-2/5 sm:w-1/3">
            Question
          </th>
          <td />
          <th scope="col" className="w-20 text-right max-sm:hidden">
            Answered
          </th>
          <th scope="col" className="w-20 text-right">
            Left here
          </th>
        </tr>
      </thead>
      <tbody>
        {questions.map((question) => {
          const answeredWidth = getShare(
            question.answeredCount,
            respondentCount,
          );
          const leftWidth = getShare(question.leftHereCount, respondentCount);

          return (
            <tr key={question.id} className="border-t [&>*]:py-2">
              <th scope="row" className="pr-4 text-left font-normal">
                <span className="flex items-center gap-2">
                  <QuestionTypeIcon
                    inputType={question.inputType}
                    className="max-sm:hidden"
                  />
                  {question.answeredCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => showAnswers(question.id)}
                      className="text-left wrap-anywhere underline-offset-4 hover:underline"
                    >
                      {question.fieldName}
                    </button>
                  ) : (
                    <span className="wrap-anywhere">{question.fieldName}</span>
                  )}
                </span>
              </th>
              <td>
                <span
                  className="flex h-4 gap-0.5"
                  title={`${getPercentage(question.answeredCount, respondentCount)}% answered, ${getPercentage(question.leftHereCount, respondentCount)}% left here`}
                >
                  {question.answeredCount > 0 && (
                    <span
                      className={cn("rounded-[2px]", CHART_COLORS.answered)}
                      style={{ width: answeredWidth }}
                    />
                  )}
                  {question.leftHereCount > 0 && (
                    <span
                      className={cn(
                        "min-w-0.5 rounded-r-sm rounded-l-[2px]",
                        CHART_COLORS.leftHere,
                      )}
                      style={{ width: leftWidth }}
                    />
                  )}
                </span>
              </td>
              <td className="text-right tabular-nums max-sm:hidden">
                {question.answeredCount}
              </td>
              <td
                className={cn(
                  "text-right tabular-nums",
                  question.leftHereCount === 0 && "text-muted-foreground",
                  question.leftHereCount > 0 &&
                    question.leftHereCount === mostLeft &&
                    "font-semibold",
                )}
              >
                {question.leftHereCount}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Moves to a question's answers. Not a link: an address with a hash left the
 * page stuck after opening a response and going back.
 */
function showAnswers(questionId: string) {
  const card = document.getElementById(getQuestionAnchor(questionId));
  card?.scrollIntoView();
  card?.focus({ preventScroll: true });
}

export function RemovedBadge() {
  return (
    <Badge variant="secondary" className="shrink-0 font-normal">
      Removed
    </Badge>
  );
}

function getShare(part: number, total: number) {
  return `${(part / total) * 100}%`;
}
