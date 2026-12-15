import { describe, expect, it, mock } from "bun:test";

mock.module("@convoform/rate-limiter", () => ({
  enforceRateLimit: {
    CORE_CREATE: mock(async () => undefined),
    CORE_EDIT: mock(async () => undefined),
  },
}));

mock.module("@convoform/analytics", () => ({
  analytics: {
    track: mock(async () => undefined),
  },
}));

const { formDesignRouter } = await import("../src/router/formDesign");

const existingDesign = {
  id: "design_1",
  formId: "form_1",
  organizationId: "org_1",
  screenType: "default-screen",
  backgroundColor: "#F9FAFB",
  fontColor: "#020817",
  useDefaultDesign: true,
  theme: {
    buttonColor: "#111111",
    buttonTextColor: null,
    accentColor: null,
    cornerRadius: "rounded",
    presetId: null,
    brandColor: null,
  },
};

function createDb({
  existing = existingDesign,
  isMember = true,
}: {
  existing?: typeof existingDesign | null;
  isMember?: boolean;
} = {}) {
  const updateSet = mock(() => ({
    where: mock(() => ({
      returning: mock(async () => [
        {
          ...existing,
          ...(updateSet.mock.calls.at(-1)?.[0] as object),
        },
      ]),
    })),
  }));
  const update = mock(() => ({ set: updateSet }));
  const deleteWhere = mock(async () => undefined);
  const deleteMock = mock(() => ({ where: deleteWhere }));

  return {
    db: {
      query: {
        formDesign: {
          findFirst: mock(async () => existing ?? undefined),
        },
        organizationMember: {
          findFirst: mock(async () =>
            isMember ? { id: "member_1" } : undefined,
          ),
        },
      },
      update,
      delete: deleteMock,
    } as any,
    updateSet,
    update,
    deleteMock,
    deleteWhere,
  };
}

function createCtx(db: unknown, userId: string | null = "user_1") {
  return {
    db,
    auth: { userId, orgId: "org_1" },
    user: userId ? { id: userId } : null,
    headers: new Headers(),
  } as any;
}

describe("formDesignRouter.patch", () => {
  it("merges a partial theme into the stored theme", async () => {
    const { db, updateSet } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    await caller.patch({
      id: "design_1",
      theme: {
        accentColor: "#2563EB",
        cornerRadius: "pill",
      },
    });

    expect(updateSet).toHaveBeenCalledTimes(1);
    expect(updateSet.mock.calls[0]?.[0]).toEqual({
      theme: {
        buttonColor: "#111111",
        buttonTextColor: null,
        accentColor: "#2563EB",
        cornerRadius: "pill",
        presetId: null,
        brandColor: null,
      },
    });
  });

  it("accepts a null theme to reset to the default look", async () => {
    const { db, updateSet } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    await caller.patch({ id: "design_1", theme: null });

    expect(updateSet.mock.calls[0]?.[0]).toEqual({ theme: null });
  });

  it("rejects unknown theme keys and invalid hex values", async () => {
    const { db, update } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    await expect(
      caller.patch({
        id: "design_1",
        // @ts-expect-error unknown key rejected by schema
        theme: { fontFamily: "Inter" },
      }),
    ).rejects.toBeDefined();

    await expect(
      caller.patch({
        id: "design_1",
        theme: { buttonColor: "blue" },
      }),
    ).rejects.toBeDefined();

    expect(update).not.toHaveBeenCalled();
  });

  it("rejects a caller outside the design's organization", async () => {
    const { db, update } = createDb({ isMember: false });
    const caller = formDesignRouter.createCaller(createCtx(db));

    await expect(
      caller.patch({ id: "design_1", theme: { accentColor: "#2563EB" } }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(update).not.toHaveBeenCalled();
  });
});

describe("formDesignRouter.delete", () => {
  it("rejects a caller outside the design's organization", async () => {
    const { db, deleteMock } = createDb({ isMember: false });
    const caller = formDesignRouter.createCaller(createCtx(db));

    await expect(caller.delete({ id: "design_1" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("deletes a design for an organization member", async () => {
    const { db, deleteMock } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    await caller.delete({ id: "design_1" });

    expect(deleteMock).toHaveBeenCalledTimes(1);
  });
});
