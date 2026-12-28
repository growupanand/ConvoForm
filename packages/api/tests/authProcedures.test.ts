import { describe, expect, it } from "bun:test";
import { TRPCError } from "@trpc/server";

import { auth } from "../src/auth";
import { authProtectedProcedure } from "../src/procedures/authProtectedProcedure";
import { orgProtectedProcedure } from "../src/procedures/orgProtectedProcedure";
import {
  type AuthSession,
  createTRPCRouter,
  mapSessionToContext,
  resolveContextMembership,
} from "../src/trpc";

const session = {
  user: {
    id: "user_1",
    name: "Ava Stone",
    email: "ava@example.com",
    emailVerified: true,
    image: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  session: {
    id: "session_1",
    token: "token",
    userId: "user_1",
    expiresAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    activeOrganizationId: "org_1",
  },
} as AuthSession;

const router = createTRPCRouter({
  whoami: authProtectedProcedure.query(({ ctx }) => ctx.userId),
  organization: orgProtectedProcedure.query(({ ctx }) => ctx.orgId),
});

function contextFor(overrides: Record<string, unknown> = {}) {
  return {
    db: {} as never,
    req: undefined,
    headers: new Headers(),
    rawBody: undefined,
    ...mapSessionToContext(session),
    ...overrides,
  } as never;
}

describe("auth configuration", () => {
  it("enables the OAuth proxy plugin for preview deployments", () => {
    expect(auth.options.plugins?.map((plugin) => plugin.id)).toContain(
      "oauth-proxy",
    );
  });
});

describe("mapSessionToContext", () => {
  it("maps a signed-in session to the tRPC context", () => {
    const context = mapSessionToContext(session);

    expect(context.auth.userId).toBe("user_1");
    expect(context.auth.orgId).toBe("org_1");
    expect(context.user?.email).toBe("ava@example.com");
  });

  it("maps a missing session to an unauthenticated context", () => {
    const context = mapSessionToContext(null);

    expect(context.auth.userId).toBeNull();
    expect(context.auth.orgId).toBeNull();
    expect(context.user).toBeNull();
  });
});

describe("auth procedures", () => {
  it("rejects an unauthenticated request", async () => {
    const caller = router.createCaller(contextFor(mapSessionToContext(null)));

    await expect(caller.whoami()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("rejects a request without an active organization", async () => {
    const caller = router.createCaller(
      contextFor(
        mapSessionToContext({
          ...session,
          session: { ...session.session, activeOrganizationId: null },
        }),
      ),
    );

    await expect(caller.organization()).rejects.toThrow(TRPCError);
    await expect(caller.organization()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("returns the user and organization for an authenticated request", async () => {
    const caller = router.createCaller(contextFor());

    await expect(caller.whoami()).resolves.toBe("user_1");
    await expect(caller.organization()).resolves.toBe("org_1");
  });

  it("drops an active organization when the membership was removed", async () => {
    const membership = await resolveContextMembership(session, {
      query: {
        organizationMember: {
          findFirst: async () => null,
        },
      },
    } as never);

    expect(membership).toEqual({ orgId: null, orgRole: null });
  });

  it("keeps an active organization while the membership exists", async () => {
    const membership = await resolveContextMembership(session, {
      query: {
        organizationMember: {
          findFirst: async () => ({ role: "admin" }),
        },
      },
    } as never);

    expect(membership).toEqual({ orgId: "org_1", orgRole: "admin" });
  });

  it("strips a stale organization from the mapped session", () => {
    const context = mapSessionToContext(session, null);

    expect(context.auth.orgId).toBeNull();
    expect(context.auth.session?.activeOrganizationId).toBeNull();
  });
});
