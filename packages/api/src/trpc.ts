/**
 * Reference - https://github.com/t3-oss/create-t3-turbo
 */

import { db } from "@convoform/db";
import { isRateLimitError } from "@convoform/rate-limiter";
import { TRPCError, initTRPC } from "@trpc/server";
import { TRPC_ERROR_CODES_BY_KEY } from "@trpc/server/unstable-core-do-not-import";
import superjson from "superjson";
import { ZodError } from "zod/v4";

import { getOrganizationRole } from "./actions/organization/getOrganizationRole";
import { auth } from "./auth";
import { getPublicErrorMessage } from "./lib/publicError";

export type QueryClientMeta = {
  allowRetry?: boolean;
};

export type SessionUser = typeof auth.$Infer.Session.user;

export type AuthSession = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

export function mapSessionToContext(
  session: AuthSession | null,
  verifiedOrgId?: string | null,
  orgRole: string | null = null,
) {
  const sessionData = session?.session ?? null;
  const orgId =
    verifiedOrgId === undefined
      ? sessionData?.activeOrganizationId ?? null
      : verifiedOrgId;

  return {
    auth: {
      userId: session?.user.id ?? null,
      orgId,
      orgRole,
      session: sessionData
        ? { ...sessionData, activeOrganizationId: orgId }
        : null,
    },
    user: session?.user ?? null,
  };
}

/**
 * Resolve the session's active organization to an organization the user still
 * belongs to, with their current role. A missing membership becomes null, so
 * org-scoped procedures cannot serve data from an organization the user was
 * removed from.
 */
export async function resolveContextMembership(
  session: AuthSession | null,
  database: typeof db,
): Promise<{ orgId: string | null; orgRole: string | null }> {
  const activeOrganizationId = session?.session.activeOrganizationId ?? null;

  if (!activeOrganizationId || !session?.user.id) {
    return { orgId: null, orgRole: null };
  }

  const orgRole = await getOrganizationRole(
    activeOrganizationId,
    session.user.id,
    { db: database },
  );

  return { orgId: orgRole === null ? null : activeOrganizationId, orgRole };
}

/**
 * 1. CONTEXT
 *
 * This section defines the "contexts" that are available in the backend API.
 *
 * These allow you to access things when processing a request, like the database, the session, etc.
 *
 * This helper generates the "internals" for a tRPC context. The API handler and RSC clients each
 * wrap this and provides the required context.
 *
 * @see https://trpc.io/docs/server/context
 */
export const createTRPCContext = async (opts?: {
  req?: Request;
  rawBody?: string;
  headers?: Headers;
}) => {
  const headers = opts?.headers ?? opts?.req?.headers ?? new Headers();
  const session = await auth.api.getSession({ headers });
  const { orgId, orgRole } = await resolveContextMembership(session, db);

  return {
    db,
    req: opts?.req,
    headers,
    rawBody: opts?.rawBody,
    ...mapSessionToContext(session, orgId, orgRole),
  };
};

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

/**
 * 2. INITIALIZATION
 *
 * This is where the trpc api is initialized, connecting the context and
 * transformer
 */
export const t = initTRPC
  .context<TRPCContext>()
  .meta<QueryClientMeta>()
  .create({
    transformer: superjson,
    errorFormatter: ({ shape, error }) => {
      // Add rate limit error data into response
      let rateLimitError = null;
      if (isRateLimitError(error) && typeof error.cause === "object") {
        shape.code = TRPC_ERROR_CODES_BY_KEY.TOO_MANY_REQUESTS;
        shape.data.httpStatus = 429;
        rateLimitError = {
          resetTimeStamp: error.resetTimeStamp,
        };
      }

      let zodError = null;
      if (error.cause instanceof ZodError) {
        zodError = error.cause.flatten();
      }

      return {
        ...shape,
        message: getPublicErrorMessage(error),
        data: {
          zodError,
          rateLimitError,
        },
      };
    },
  });

/**
 * Create a server-side caller
 * @see https://trpc.io/docs/server/server-side-calls
 */
export const createCaller = t.createCallerFactory;

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these
 * a lot in the /src/server/api/routers folder
 */

/**
 * This is how you create new routers and subrouters in your tRPC API
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;
export const mergeRouters = t.mergeRouters;

export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.auth.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: {
      auth: {
        ...ctx.auth,
        userId: ctx.auth.userId,
      },
      user: ctx.user,
    },
  });
});
