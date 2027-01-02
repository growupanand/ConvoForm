import { analytics } from "@convoform/analytics";
import { TRPCError } from "@trpc/server";
import {
  AUDITED_PROCEDURES,
  describeAuditedInput,
  recordAuditLog,
} from "../lib/auditLog";
import type { SessionUser } from "../trpc";
import { publicProcedure } from "./publicProcedure";

/**
 * Protected (authenticated) procedure
 *
 * If you want a query or mutation to ONLY be accessible to logged in users, use this. It verifies
 * the session is valid and guarantees `ctx.user` is not null.
 *
 * @see https://trpc.io/docs/procedures
 */
export const authProtectedProcedure = publicProcedure
  .use(({ ctx, next }) => {
    if (!isValidUserInCtx(ctx)) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "User not logged in",
      });
    }

    // Make ctx.userId non-nullable in protected procedures
    return next({
      ctx: {
        ...ctx,
        auth: {
          ...ctx.auth,
          userId: ctx.auth.userId,
        },
        userId: ctx.auth.userId,
        analytics,
      },
    });
  })
  .use(async ({ ctx, next, path, getRawInput }) => {
    const result = await next();

    if (result.ok && AUDITED_PROCEDURES.has(path)) {
      await recordAuditLog(
        {
          action: path,
          userId: ctx.userId,
          organizationId: ctx.auth.orgId,
          ...describeAuditedInput(await getRawInput()),
        },
        ctx,
      );
    }

    return result;
  });

function isValidUserInCtx(
  ctx: Record<string, any>,
): ctx is { auth: { userId: string }; user: SessionUser } {
  return typeof ctx.auth.userId === "string" && ctx.user != null;
}
