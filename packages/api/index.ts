import { type AppRouter, appRouter } from "./src/router/root";
import { type TRPCContext, createCaller, createTRPCContext } from "./src/trpc";

export type { AppRouter, TRPCContext };
export { auth } from "./src/auth";
export {
  ensurePersonalWorkspace,
  personalWorkspaceName,
} from "@convoform/db/src/authMigration";
export type { SessionUser } from "./src/trpc";
export type {
  AnalyticsRange,
  FormAnalytics,
  LeadCount,
  PeriodTotals,
  TimelineDay,
  QuestionAnswer,
  QuestionAnalytics,
  QuestionSummary,
} from "./src/lib/formAnalytics";
export type {
  Dashboard,
  DashboardBucket,
  DashboardForm,
  DashboardFormTotals,
  DashboardRange,
  DashboardSetup,
  DashboardTotals,
} from "./src/lib/dashboard";
export { createTRPCContext, appRouter, createCaller };
export * from "./src/env";
