"use client";

import type {
  AnalyticsRange,
  FormAnalytics as FormAnalyticsData,
} from "@convoform/api";
import { MIN_RESPONDENTS_FOR_TIMELINE } from "@convoform/common";

import { EmptyCard } from "@/components/common/emptyCard";
import { PeriodPanel } from "@/components/common/periodPanel";
import { QueryComponent } from "@/components/queryComponents/queryComponent";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { Card, Skeleton, Tabs, TabsList, TabsTrigger } from "@convoform/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { ChartColumnIncreasing } from "lucide-react";
import { arrangeQuestions, pluralize } from "./analytics.utils";
import { AnalyticsPeriodContext, useAnalyticsRange } from "./analyticsPeriod";
import { AnalyticsSection } from "./analyticsSection";
import { AnalyticsSummary } from "./analyticsSummary";
import { DropOffTable } from "./dropOffTable";
import { LeadsSection } from "./leadsSection";
import { ProgressFunnel } from "./progressFunnel";
import { QuestionCard } from "./questionCard";
import { ResponsesOverTime } from "./responsesOverTime";
import { RANGE_LABELS } from "./timeline.utils";

const RANGES = Object.keys(RANGE_LABELS) as AnalyticsRange[];

export function FormAnalytics({ formId }: { formId: string }) {
  const [range, setRange] = useAnalyticsRange();
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const query = api.conversation.formAnalytics.useQuery(
    { formId, range, timeZone },
    { placeholderData: keepPreviousData },
  );
  const canFilter =
    // A shared address can ask for a period that a small form does not offer.
    range !== "all" ||
    (query.data !== undefined &&
      query.data.allTimeRespondentCount >= MIN_RESPONDENTS_FOR_TIMELINE);

  return (
    <Tabs
      value={range}
      onValueChange={(value) => setRange(value as AnalyticsRange)}
      // Room for a scrollbar that floats above the page, as on a Mac.
      className="pr-4"
    >
      <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium text-2xl capitalize">
          <ChartColumnIncreasing className="mr-2 inline size-6" />
          <span className="transition-all-conversation-heading">Responses</span>{" "}
          <span>Analytics</span>
        </h2>
        {canFilter && (
          <TabsList aria-label="Period">
            {RANGES.map((value) => (
              <TabsTrigger key={value} value={value}>
                {RANGE_LABELS[value]}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
      </div>
      <PeriodPanel value={range} hasSwitch={canFilter}>
        <QueryComponent
          query={query}
          loadingComponent={<FormAnalyticsSkeleton />}
        >
          {(analytics) => (
            <div
              aria-busy={query.isPlaceholderData}
              className={cn(
                "@container space-y-10 transition-opacity",
                query.isPlaceholderData && "opacity-50",
              )}
            >
              <AnalyticsPeriodContext.Provider
                value={{ range: analytics.range, timeZone }}
              >
                <Sections formId={formId} analytics={analytics} />
              </AnalyticsPeriodContext.Provider>
            </div>
          )}
        </QueryComponent>
      </PeriodPanel>
    </Tabs>
  );
}

/**
 * Which sections there are depends on all responses of the form, never on the
 * chosen period. Another period only changes the numbers in them.
 */
function Sections({
  formId,
  analytics,
}: {
  formId: string;
  analytics: FormAnalyticsData;
}) {
  const { allTimeRespondentCount, leads } = analytics;

  if (allTimeRespondentCount === 0) {
    return (
      <div className="space-y-3">
        <LiveNow count={analytics.liveCount} />
        <EmptyCard
          title="No responses yet"
          description="Share your form. This page fills in as people answer."
        />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        <LiveNow count={analytics.liveCount} />
        <AnalyticsSummary analytics={analytics} />
      </div>
      {allTimeRespondentCount >= MIN_RESPONDENTS_FOR_TIMELINE && (
        <ResponsesOverTime days={analytics.timeline} />
      )}
      <ProgressFunnel analytics={analytics} />
      <DropOffTable analytics={analytics} />
      {leads && (
        <LeadsSection formId={formId} leads={leads} since={analytics.since} />
      )}
      <Answers formId={formId} analytics={analytics} />
    </>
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
  const { cards, isExtraCardWide } = arrangeQuestions(
    answered,
    unansweredCount > 0,
  );

  return (
    <AnalyticsSection title="Answers">
      <div className="grid gap-4 @3xl:grid-cols-2">
        {cards.map((card) => (
          <QuestionCard key={card.question.id} formId={formId} {...card} />
        ))}
        {unansweredCount > 0 && (
          <Card
            noShadow
            className={cn(
              "flex flex-col justify-center border-dashed bg-transparent p-4 sm:px-5",
              isExtraCardWide && "@3xl:col-span-2",
            )}
          >
            <h4 className="font-medium">
              {pluralize(unansweredCount, "question")}{" "}
              {unansweredCount === 1 ? "has" : "have"} no answers{" "}
              {analytics.range === "all" ? "yet" : "in this period"}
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
