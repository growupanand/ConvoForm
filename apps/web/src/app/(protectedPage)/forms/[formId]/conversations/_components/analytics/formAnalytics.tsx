"use client";

import type { FormAnalytics as FormAnalyticsData } from "@convoform/api";

import { EmptyCard } from "@/components/common/emptyCard";
import { QueryComponent } from "@/components/queryComponents/queryComponent";
import { api } from "@/trpc/react";
import { Card, Skeleton } from "@convoform/ui";
import { pluralize } from "./analytics.utils";
import { AnalyticsSection } from "./analyticsSection";
import { AnalyticsSummary } from "./analyticsSummary";
import { BarList } from "./chartParts";
import { DropOffTable } from "./dropOffTable";
import { PeopleProgress } from "./peopleProgress";
import { QuestionCard } from "./questionCard";

export function FormAnalytics({ formId }: { formId: string }) {
  const query = api.conversation.formAnalytics.useQuery({ formId });

  return (
    <QueryComponent query={query} loadingComponent={<FormAnalyticsSkeleton />}>
      {(analytics) => (
        <div className="@container space-y-10">
          <div className="space-y-3">
            <LiveNow count={analytics.liveCount} />
            {analytics.respondentCount > 0 ? (
              <AnalyticsSummary analytics={analytics} />
            ) : (
              <EmptyCard
                title="No responses yet"
                description="Share your form. This page fills in as people answer."
              />
            )}
          </div>
          {analytics.respondentCount > 0 && (
            <>
              <StepsReached analytics={analytics} />
              {analytics.people ? (
                <PeopleProgress
                  formId={formId}
                  people={analytics.people}
                  questions={analytics.questions}
                />
              ) : (
                <DropOffTable analytics={analytics} />
              )}
              <Answers formId={formId} analytics={analytics} />
            </>
          )}
        </div>
      )}
    </QueryComponent>
  );
}

function LiveNow({ count }: { count: number }) {
  if (count === 0) return null;

  return (
    <p className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="size-2 animate-pulse rounded-full bg-brand-600 motion-reduce:animate-none"
      />
      {count === 1
        ? "1 person is filling it in now"
        : `${count} people are filling it in now`}
    </p>
  );
}

function StepsReached({ analytics }: { analytics: FormAnalyticsData }) {
  const { respondentCount, leftWithoutAnswerCount, finishedCount } = analytics;

  return (
    <AnalyticsSection title="How far people get">
      <Card noShadow className="p-4 sm:px-5">
        <BarList
          fullCount={respondentCount}
          rows={[
            { label: "Started", count: respondentCount },
            {
              label: "Answered at least one question",
              count: respondentCount - leftWithoutAnswerCount,
            },
            { label: "Finished", count: finishedCount },
          ]}
        />
      </Card>
    </AnalyticsSection>
  );
}

function Answers({
  formId,
  analytics,
}: {
  formId: string;
  analytics: FormAnalyticsData;
}) {
  const answered = analytics.questions.filter(
    (question) => question.answeredCount > 0,
  );
  const unansweredCount = analytics.questions.length - answered.length;

  return (
    <AnalyticsSection title="Answers">
      <div className="grid gap-4 @3xl:grid-cols-2">
        {answered.map((question) => (
          <QuestionCard key={question.id} formId={formId} question={question} />
        ))}
        {unansweredCount > 0 && (
          <Card
            noShadow
            className="flex flex-col justify-center border-dashed bg-transparent p-4 sm:px-5"
          >
            <h4 className="font-medium">
              {pluralize(unansweredCount, "question")}{" "}
              {unansweredCount === 1 ? "has" : "have"} no answers yet
            </h4>
            <p className="text-muted-foreground">
              {unansweredCount === 1 ? "It appears" : "They appear"} here once
              someone answers.
            </p>
          </Card>
        )}
      </div>
    </AnalyticsSection>
  );
}

function FormAnalyticsSkeleton() {
  return (
    <div className="space-y-10">
      <Skeleton className="h-32 rounded-xl" />
      <div className="space-y-3">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
