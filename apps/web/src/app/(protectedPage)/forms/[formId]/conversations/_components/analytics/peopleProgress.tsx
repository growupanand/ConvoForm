import type {
  FormAnalytics,
  PersonProgress,
  QuestionAnalytics,
} from "@convoform/api";
import Link from "next/link";

import { cn, timeAgo } from "@/lib/utils";
import { Card } from "@convoform/ui";
import { pluralize } from "./analytics.utils";
import { AnalyticsSection } from "./analyticsSection";
import { CHART_COLORS, ChartLegend } from "./chartParts";

type Props = {
  formId: string;
  people: PersonProgress[];
  questions: FormAnalytics["questions"];
};

/** One row per person, for forms with too few respondents for totals. */
export function PeopleProgress({ formId, people, questions }: Props) {
  // Columns nobody reached would only push the useful ones off screen.
  const lastReachedIndex = questions.findLastIndex(isReached);
  const shownQuestions = questions.slice(0, lastReachedIndex + 1);
  const hiddenCount = questions.length - shownQuestions.length;

  return (
    <AnalyticsSection
      title="How far each person got"
      description={
        hiddenCount > 0
          ? `Nobody reached the last ${pluralize(hiddenCount, "question")}, so ${hiddenCount === 1 ? "it is" : "they are"} not shown.`
          : undefined
      }
      aside={<ChartLegend colors={["answered", "leftHere", "notReached"]} />}
    >
      <Card
        noShadow
        // Focusable, so the table can be scrolled with the keyboard.
        tabIndex={0}
        role="region"
        aria-label="How far each person got"
        className="overflow-x-auto p-4 sm:px-5"
      >
        <table
          className="w-full table-fixed"
          style={{ minWidth: `${16 + shownQuestions.length * 3.25}rem` }}
        >
          <thead>
            <tr className="align-bottom text-left text-sm [&>th]:pb-2 [&>th]:font-normal">
              <th scope="col" className="w-32 pr-3 text-muted-foreground">
                Person
              </th>
              {shownQuestions.map((question) => (
                <th
                  key={question.id}
                  scope="col"
                  title={question.fieldName}
                  className="px-0.5 text-xs leading-tight"
                >
                  <span className="line-clamp-3 hyphens-auto wrap-break-word tracking-tight">
                    {question.fieldName}
                  </span>
                </th>
              ))}
              <th scope="col" className="w-28 pl-3 text-muted-foreground">
                Started
              </th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.conversationId} className="border-t [&>*]:py-1.5">
                <th scope="row" className="pr-3 text-left font-normal">
                  <Link
                    href={`/forms/${formId}/conversations/${person.conversationId}`}
                    title={person.name}
                    className="block truncate underline-offset-4 hover:underline"
                  >
                    {person.name}
                  </Link>
                </th>
                {shownQuestions.map((question) => (
                  <td key={question.id} className="px-0.5">
                    <ProgressCell person={person} question={question} />
                  </td>
                ))}
                <td className="whitespace-nowrap pl-3 text-muted-foreground text-sm">
                  {timeAgo(person.startedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </AnalyticsSection>
  );
}

function ProgressCell({
  person,
  question,
}: {
  person: PersonProgress;
  question: QuestionAnalytics;
}) {
  const [label, color] = person.answeredQuestionIds.includes(question.id)
    ? ["Answered", CHART_COLORS.answered]
    : person.leftAtQuestionId === question.id
      ? ["Left here", CHART_COLORS.leftHere]
      : person.isFinished
        ? ["Not asked", CHART_COLORS.notReached]
        : ["Not reached", CHART_COLORS.notReached];

  return (
    <span title={label} className={cn("block h-5 rounded-sm", color)}>
      <span className="sr-only">{label}</span>
    </span>
  );
}

function isReached(question: QuestionAnalytics) {
  return question.answeredCount > 0 || question.leftHereCount > 0;
}
