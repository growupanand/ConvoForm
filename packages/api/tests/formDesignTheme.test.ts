import { describe, expect, it, mock } from "bun:test";

mock.module("@convoform/rate-limiter", () => ({
  enforceRateLimit: {
    CORE_CREATE: mock(async () => undefined),
    CORE_EDIT: mock(async () => undefined),
  },
  isRateLimitError: () => false,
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
  screenType: "landing-screen",
  backgroundColor: "#F9FAFB",
  fontColor: "#020817",
  theme: {
    buttonColor: "#111111",
    buttonTextColor: null,
    accentColor: null,
    cornerRadius: "rounded",
    fontSize: "medium",
    presetId: null,
    brandColor: null,
  },
};

function createDb({
  existing = existingDesign,
  isFormInOrg = true,
}: {
  existing?: typeof existingDesign | null;
  isFormInOrg?: boolean;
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
  const insertedRows: Array<Record<string, unknown>> = [];
  const conflictTargets: Array<{
    target: unknown;
    set: Record<string, unknown>;
  }> = [];
  const insert = mock(() => ({
    values: mock((values: Record<string, unknown>) => {
      insertedRows.push(values);
      return {
        onConflictDoUpdate: mock(
          (config: { target: unknown; set: Record<string, unknown> }) => {
            conflictTargets.push(config);
            return {
              returning: mock(async () => [
                {
                  id: existing?.id ?? "design_new",
                  ...values,
                  ...config.set,
                },
              ]),
            };
          },
        ),
      };
    }),
  }));

  return {
    db: {
      query: {
        formDesign: {
          findFirst: mock(async () => existing ?? undefined),
        },
        form: {
          findFirst: mock(async () =>
            isFormInOrg ? { id: "form_1" } : undefined,
          ),
        },
      },
      update,
      delete: deleteMock,
      insert,
    } as any,
    updateSet,
    update,
    deleteMock,
    deleteWhere,
    insert,
    insertedRows,
    conflictTargets,
  };
}

function createCtx(db: unknown, userId: string | null = "user_1") {
  return {
    db,
    auth: { userId, orgId: "org_1", orgRole: "owner" },
    user: userId ? { id: userId } : null,
    headers: new Headers(),
  } as any;
}

describe("formDesignRouter.create", () => {
  it("upserts by formId and screenType so a second save updates the same row", async () => {
    const { db, insertedRows, conflictTargets } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    const result = await caller.create({
      formId: "form_1",
      organizationId: "org_1",
      screenType: "questions-screen",
      backgroundColor: "#FFFFFF",
      fontColor: "#111111",
      theme: null,
    });

    expect(insertedRows[0]).toMatchObject({
      formId: "form_1",
      screenType: "questions-screen",
      backgroundColor: "#FFFFFF",
      fontColor: "#111111",
      theme: null,
    });
    expect(conflictTargets).toHaveLength(1);
    expect(conflictTargets[0]?.set).toMatchObject({
      backgroundColor: "#FFFFFF",
      fontColor: "#111111",
      theme: null,
    });
    expect(result.screenType).toBe("questions-screen");
  });

  it("rejects a form outside the caller's organization", async () => {
    const { db, insert } = createDb({ isFormInOrg: false });
    const caller = formDesignRouter.createCaller(createCtx(db));

    await expect(
      caller.create({
        formId: "form_other",
        organizationId: "org_other",
        screenType: "questions-screen",
        backgroundColor: "#FFFFFF",
        fontColor: "#111111",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(insert).not.toHaveBeenCalled();
  });

  it("saves the caller's organization, not the one the client sent", async () => {
    const { db, insertedRows } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    await caller.create({
      formId: "form_1",
      organizationId: "org_other",
      screenType: "questions-screen",
      backgroundColor: "#FFFFFF",
      fontColor: "#111111",
    });

    expect(insertedRows[0]).toMatchObject({ organizationId: "org_1" });
  });
});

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
        fontSize: "medium",
        presetId: null,
        brandColor: null,
      },
    });
  });

  it("merges a font size patch into the stored theme", async () => {
    const { db, updateSet } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    await caller.patch({
      id: "design_1",
      theme: { fontSize: "large" },
    });

    expect(updateSet.mock.calls[0]?.[0]).toEqual({
      theme: {
        buttonColor: "#111111",
        buttonTextColor: null,
        accentColor: null,
        cornerRadius: "rounded",
        fontSize: "large",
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
    const { db, update } = createDb({ isFormInOrg: false });
    const caller = formDesignRouter.createCaller(createCtx(db));

    await expect(
      caller.patch({ id: "design_1", theme: { accentColor: "#2563EB" } }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(update).not.toHaveBeenCalled();
  });
});

describe("formDesignRouter.patch ownership", () => {
  it("never moves a design to another form or organization", async () => {
    const { db, updateSet } = createDb();
    const caller = formDesignRouter.createCaller(createCtx(db));

    await caller.patch({
      id: "design_1",
      formId: "form_other",
      organizationId: "org_other",
      fontColor: "#111111",
    });

    expect(updateSet.mock.calls[0]?.[0]).toEqual({ fontColor: "#111111" });
  });
});

describe("formDesignRouter.delete", () => {
  it("rejects a caller outside the design's organization", async () => {
    const { db, deleteMock } = createDb({ isFormInOrg: false });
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
