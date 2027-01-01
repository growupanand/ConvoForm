import { isConversationInProgress } from "@convoform/common";
import { createDayCounter, getDaySpans, toDayString } from "../calendarDays";
import { getQuantile } from "../formAnalytics/numberStats";
import { DASHBOARD_RANGES } from "./types";
import type {
  Dashboard,
  DashboardBucket,
  DashboardConversation,
  DashboardForm,
  DashboardFormTotals,
  DashboardRange,
  DashboardSetup,
  DashboardTotals,
} from "./types";

const MAX_CHART_FORMS = 4;
/** Long enough for the longest range, which decides who gets a color. */
const CHART_FORMS_DAYS = Math.max(...DASHBOARD_RANGES);
/** Days per bar or point. 90 single days would be too thin to read. */
const BUCKET_DAYS: Record<DashboardRange, number> = { 30: 1, 90: 7 };

type BuildDashboardInput = {
  /** Without owner previews. Older rows than needed are ignored. */
  conversations: DashboardConversation[];
  forms: DashboardForm[];
  setup: DashboardSetup;
  range: DashboardRange;
  /** IANA name, so days match the viewer's calendar. */
  timeZone: string;
  now?: number;
};

export function buildDashboard({
  conversations,
  forms,
  setup,
  range,
  timeZone,
  now = Date.now(),
}: BuildDashboardInput): Dashboard {
  const getDay = createDayCounter(timeZone);
  const today = getDay(new Date(now));
  const dated: DatedConversation[] = [];
  let liveCount = 0;

  for (const conversation of conversations) {
    if (isConversationInProgress(conversation, now)) {
      liveCount += 1;
    } else {
      const daysAgo = Math.max(0, today - getDay(conversation.createdAt));
      dated.push({ ...conversation, daysAgo });
    }
  }

  const between = (from: number, to: number) =>
    dated.filter(({ daysAgo }) => daysAgo >= from && daysAgo < to);
  const current = between(0, range);
  const previous = between(range, range * 2);
  const formTotals = countPerForm(current);
  const chartFormIds = countPerForm(between(0, CHART_FORMS_DAYS))
    .slice(0, MAX_CHART_FORMS)
    .map(({ formId }) => formId);

  return {
    range,
    liveCount,
    current: getTotals(current),
    previous: getTotals(previous),
    buckets: getBuckets(current, { range, today, chartFormIds }),
    forms,
    chartFormIds,
    formTotals,
    setup,
  };
}

type DatedConversation = DashboardConversation & { daysAgo: number };

function getTotals(conversations: DatedConversation[]): DashboardTotals {
  const finishTimes = conversations
    .flatMap(({ createdAt, finishedAt }) =>
      finishedAt ? [finishedAt.getTime() - createdAt.getTime()] : [],
    )
    .sort((first, second) => first - second);

  return {
    startedCount: conversations.length,
    finishedCount: finishTimes.length,
    medianFinishTimeMs:
      finishTimes.length > 0 ? Math.round(getQuantile(finishTimes, 0.5)) : null,
  };
}

function getBuckets(
  conversations: DatedConversation[],
  {
    range,
    today,
    chartFormIds,
  }: { range: DashboardRange; today: number; chartFormIds: string[] },
): DashboardBucket[] {
  const size = BUCKET_DAYS[range];
  const buckets = getDaySpans(today - range + 1, today, size).map(
    ({ first, last }): DashboardBucket => ({
      from: toDayString(first),
      to: toDayString(last),
      startedCount: 0,
      startedByForm: {},
    }),
  );

  for (const { daysAgo, formId } of conversations) {
    const bucket = buckets[buckets.length - 1 - Math.floor(daysAgo / size)];
    if (!bucket) continue;
    bucket.startedCount += 1;
    if (chartFormIds.includes(formId)) {
      bucket.startedByForm[formId] = (bucket.startedByForm[formId] ?? 0) + 1;
    }
  }

  return buckets;
}

/** Most started first. */
function countPerForm(
  conversations: DatedConversation[],
): DashboardFormTotals[] {
  const totals = new Map<string, DashboardFormTotals>();

  for (const { formId, createdAt, finishedAt } of conversations) {
    const form = totals.get(formId) ?? {
      formId,
      startedCount: 0,
      finishedCount: 0,
      lastStartedAt: createdAt,
    };
    form.startedCount += 1;
    if (finishedAt) form.finishedCount += 1;
    if (createdAt > form.lastStartedAt) form.lastStartedAt = createdAt;
    totals.set(formId, form);
  }

  return [...totals.values()].sort(
    (first, second) =>
      second.startedCount - first.startedCount ||
      second.lastStartedAt.getTime() - first.lastStartedAt.getTime(),
  );
}
