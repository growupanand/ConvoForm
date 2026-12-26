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
  FormAnalytics,
  QuestionAnswer,
  PersonProgress,
  QuestionAnalytics,
  QuestionSummary,
} from "./src/lib/formAnalytics";
export { createTRPCContext, appRouter, createCaller };
export * from "./src/env";
