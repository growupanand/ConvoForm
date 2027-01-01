"use client";

import type { Dashboard, DashboardRange } from "@convoform/api";
import { Tabs, TabsList, TabsTrigger } from "@convoform/ui";
import { keepPreviousData } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { PeriodPanel } from "@/components/common/periodPanel";
import { QueryComponent } from "@/components/queryComponents/queryComponent";
import { useOrgId } from "@/contexts/OrgIdContext";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { PageShell } from "../../_components/pageShell";
import { DashboardCard } from "./dashboardCard";
import { FormLookProvider } from "./formLook";
import { FormsTable, FormsTableSkeleton } from "./formsTable";
import { RecentResponses, RecentResponsesSkeleton } from "./recentResponses";
import { ResponsesByForm, ResponsesByFormSkeleton } from "./responsesByForm";
import { SetupSteps } from "./setupSteps";
import { SummaryCards, SummaryCardsSkeleton } from "./summaryCards";

const RANGES: DashboardRange[] = [30, 90];
const RECENT_COUNT = 5;

export function DashboardContent() {
  const orgId = useOrgId();
  const [range, setRange] = useState<DashboardRange>(30);
  const query = api.metrics.getDashboard.useQuery(
    {
      range,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    { placeholderData: keepPreviousData },
  );
  const isSettingUp = query.data?.setup.lastResponseAt === null;

  return (
    <Tabs
      value={String(range)}
      onValueChange={(value) => setRange(Number(value) as DashboardRange)}
    >
      <PageShell
        title="Dashboard"
        actionButton={
          !isSettingUp && (
            <TabsList aria-label="Period">
              {RANGES.map((days) => (
                <TabsTrigger key={days} value={String(days)}>
                  {days} days
                </TabsTrigger>
              ))}
            </TabsList>
          )
        }
      >
        <PeriodPanel value={String(range)} hasSwitch={!isSettingUp}>
          <QueryComponent
            key={orgId}
            query={query}
            loadingComponent={<DashboardSkeleton />}
          >
            {(dashboard) =>
              dashboard.setup.lastResponseAt ? (
                <div
                  aria-busy={query.isPlaceholderData}
                  className={cn(
                    "transition-opacity",
                    query.isPlaceholderData && "opacity-50",
                  )}
                >
                  <DashboardSections dashboard={dashboard} />
                </div>
              ) : (
                <SetupSteps
                  setup={dashboard.setup}
                  hasForm={dashboard.forms.length > 0}
                />
              )
            }
          </QueryComponent>
        </PeriodPanel>
      </PageShell>
    </Tabs>
  );
}

/**
 * The same sections in the same places for every period, so that switching it
 * only changes the numbers. Sections without data say so instead of leaving.
 */
function DashboardSections({ dashboard }: { dashboard: Dashboard }) {
  const { buckets, liveCount, forms, chartFormIds, formTotals } = dashboard;

  return (
    <FormLookProvider forms={forms} chartFormIds={chartFormIds}>
      <div className="space-y-4">
        <LiveNow count={liveCount} />
        <DashboardLayout
          summary={<SummaryCards dashboard={dashboard} />}
          responses={
            <ResponsesByForm buckets={buckets} chartFormIds={chartFormIds} />
          }
          forms={<FormsTable forms={formTotals} />}
          recent={<RecentResponses take={RECENT_COUNT} />}
        />
      </div>
    </FormLookProvider>
  );
}

/** Shared by the page and its skeleton, so loading never moves anything. */
function DashboardLayout(
  sections: Record<
    "summary" | "responses" | "forms" | "recent",
    React.ReactNode
  >,
) {
  return (
    <div className="space-y-4">
      {sections.summary}
      <DashboardCard title="Responses by form">
        {sections.responses}
      </DashboardCard>
      <DashboardCard
        title="Your forms"
        aside={
          <Link
            href="/forms"
            className="text-muted-foreground text-sm underline-offset-4 hover:underline"
          >
            All forms
          </Link>
        }
      >
        {sections.forms}
      </DashboardCard>
      <DashboardCard title="Recent responses">{sections.recent}</DashboardCard>
    </div>
  );
}

function LiveNow({ count }: { count: number }) {
  if (count === 0) return null;

  return (
    <p className="flex items-center gap-2 text-sm">
      <span
        aria-hidden="true"
        className="size-2 animate-pulse rounded-full bg-brand-600 motion-reduce:animate-none"
      />
      {count === 1
        ? "1 person is filling in a form now"
        : `${count} people are filling in a form now`}
    </p>
  );
}

function DashboardSkeleton() {
  return (
    <DashboardLayout
      summary={<SummaryCardsSkeleton />}
      responses={<ResponsesByFormSkeleton />}
      forms={<FormsTableSkeleton />}
      recent={<RecentResponsesSkeleton rows={RECENT_COUNT} />}
    />
  );
}
