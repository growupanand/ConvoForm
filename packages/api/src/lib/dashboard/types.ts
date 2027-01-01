import type { Conversation } from "@convoform/db/src/schema";

export const DASHBOARD_RANGES = [30, 90] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export type DashboardConversation = Pick<
  Conversation,
  | "formId"
  | "createdAt"
  | "updatedAt"
  | "finishedAt"
  | "isInProgress"
  | "channelType"
>;

/** Every form of the organization. Names can repeat, so the date is needed. */
export type DashboardForm = { id: string; name: string; createdAt: Date };

/** People who finished or left. Those still filling in a form don't count. */
export type DashboardTotals = {
  startedCount: number;
  finishedCount: number;
  medianFinishTimeMs: number | null;
};

/** One bar. `from` and `to` are days such as "2026-12-31". */
export type DashboardBucket = {
  from: string;
  to: string;
  startedCount: number;
  /** Only for `chartFormIds`. What is missing belongs to other forms. */
  startedByForm: Record<string, number>;
};

export type DashboardFormTotals = {
  formId: string;
  startedCount: number;
  finishedCount: number;
  lastStartedAt: Date;
};

export type DashboardSetup = {
  hasPublishedForm: boolean;
  /** When the newest response of all time started, or null without any. */
  lastResponseAt: Date | null;
};

export type Dashboard = {
  range: DashboardRange;
  liveCount: number;
  current: DashboardTotals;
  /** The same number of days, right before the current ones. */
  previous: DashboardTotals;
  /** Oldest first, without gaps. Adds up to `current`. */
  buckets: DashboardBucket[];
  forms: DashboardForm[];
  /**
   * Busiest forms, drawn with a color of their own. The same for every range,
   * so that a form keeps its color when the range changes.
   */
  chartFormIds: string[];
  /** Forms with responses in the current period, most started first. */
  formTotals: DashboardFormTotals[];
  setup: DashboardSetup;
};
