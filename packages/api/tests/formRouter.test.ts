import { describe, expect, it, mock } from "bun:test";
import { eq } from "@convoform/db";
import { form } from "@convoform/db/src/schema";
import { TRPCError } from "@trpc/server";

mock.module("@convoform/rate-limiter", () => ({
  enforceRateLimit: {
    CORE_CREATE: mock(async () => undefined),
    CORE_EDIT: mock(async () => undefined),
  },
}));

import { formRouter } from "../src/router/form";

const mockUserId = "user_123";
const mockOrgId = "org_123";
const mockOtherOrgId = "org_456";
const mockFormId = "form_123";

const mockForm = {
  id: mockFormId,
  userId: mockUserId,
  organizationId: mockOrgId,
  name: "Test form",
};

function createCtx(db: unknown) {
  return {
    db,
    auth: {
      userId: mockUserId,
      orgId: mockOrgId,
      orgRole: "owner",
    },
    user: {},
    analytics: {
      track: mock(async () => undefined),
    },
  } as any;
}

function createUpdateDbMock(returningRows: unknown[]) {
  const returning = mock(async () => returningRows);
  const where = mock(() => ({ returning }));
  const set = mock(() => ({ where }));
  const update = mock(() => ({ set }));

  const tx = {
    update,
    query: {
      formVersion: { findFirst: mock(async () => undefined) },
      form: { findFirst: mock(async () => null) },
    },
  };
  const transaction = mock(async (callback: (tx: typeof tx) => unknown) =>
    callback(tx),
  );

  return { db: { update, transaction }, returning, where, set, update };
}

function createDeleteDbMock(deletedRows: unknown[]) {
  const deleteReturning = mock(async () => deletedRows);
  const deleteWhere = mock(() => ({ returning: deleteReturning }));
  const deleteMock = mock(() => ({ where: deleteWhere }));

  const fileFindMany = mock(async () => []);
  const fileUpdateWhere = mock(async () => undefined);
  const fileUpdateSet = mock(() => ({ where: fileUpdateWhere }));
  const fileUpdate = mock(() => ({ set: fileUpdateSet }));

  const tx = {
    delete: deleteMock,
    query: {
      fileUpload: { findMany: fileFindMany },
      formSpreadsheet: { findFirst: mock(async () => null) },
    },
    update: fileUpdate,
  };

  const transaction = mock(async (callback: (tx: typeof tx) => unknown) =>
    callback(tx),
  );

  return {
    db: { transaction },
    deleteMock,
    deleteWhere,
    fileFindMany,
    fileUpdate,
    fileUpdateSet,
    transaction,
  };
}

function collectCondition(condition: any) {
  const values: unknown[] = [];
  const columns: string[] = [];

  const walk = (chunk: any) => {
    if (!chunk || typeof chunk !== "object") {
      return;
    }

    if (chunk.constructor?.name === "Param") {
      values.push(chunk.value);
    }

    if (chunk.table && typeof chunk.name === "string") {
      columns.push(chunk.name);
    }

    if (Array.isArray(chunk.queryChunks)) {
      for (const child of chunk.queryChunks) {
        walk(child);
      }
    }
  };

  walk(condition);

  return { values, columns };
}

async function expectNotFound(promise: Promise<unknown>) {
  let error: unknown;

  try {
    await promise;
  } catch (caughtError) {
    error = caughtError;
  }

  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe("NOT_FOUND");
}

describe("formRouter", () => {
  describe("getAll", () => {
    it("only queries forms from the caller's organization", async () => {
      const findMany = mock(async () => [mockForm]);
      const db = { query: { form: { findMany } } };

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.getAll();

      expect(result).toEqual([mockForm]);

      const where = findMany.mock.calls[0]?.[0]?.where;
      expect(typeof where).toBe("function");

      const condition = where(form, { eq });
      const { values, columns } = collectCondition(condition);

      expect(columns).toContain("organizationId");
      expect(values).toContain(mockOrgId);
      expect(values).not.toContain(mockOtherOrgId);
    });
  });

  describe("patch", () => {
    it("updates a form that belongs to the caller's organization", async () => {
      const { db, where } = createUpdateDbMock([
        { ...mockForm, name: "Updated form" },
      ]);

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.patch({
        id: mockFormId,
        name: "Updated form",
      });

      expect(result.name).toBe("Updated form");

      const condition = where.mock.calls[0]?.[0];
      const { values, columns } = collectCondition(condition);

      expect(columns).toContain("organizationId");
      expect(values).toContain(mockFormId);
      expect(values).toContain(mockOrgId);
    });

    it("saves tone of voice through the patch mutation", async () => {
      const tone = { preset: "concise" as const, customText: "" };
      const { db, set } = createUpdateDbMock([{ ...mockForm, tone }]);

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.patch({ id: mockFormId, tone });

      expect(result.tone).toEqual(tone);
      expect(set).toHaveBeenCalledWith(expect.objectContaining({ tone }));
    });

    it("does not inject a default tone when patching unrelated fields", async () => {
      const { db, set } = createUpdateDbMock([
        { ...mockForm, name: "Renamed" },
      ]);

      const caller = formRouter.createCaller(createCtx(db));
      await caller.patch({ id: mockFormId, name: "Renamed" });

      expect(set).toHaveBeenCalledWith(
        expect.not.objectContaining({ tone: expect.anything() }),
      );
    });

    it("rejects an empty custom tone", async () => {
      const { db } = createUpdateDbMock([]);
      const caller = formRouter.createCaller(createCtx(db));

      await expect(
        caller.patch({
          id: mockFormId,
          tone: { preset: "custom", customText: "" },
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("saves hidden fields through the patch mutation", async () => {
      const { db, set } = createUpdateDbMock([
        { ...mockForm, hiddenFields: ["advisor_code"] },
      ]);

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.patch({
        id: mockFormId,
        hiddenFields: ["advisor_code"],
      });

      expect(result.hiddenFields).toEqual(["advisor_code"]);
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ hiddenFields: ["advisor_code"] }),
      );
    });

    it("returns NOT_FOUND and does not update a form from another organization", async () => {
      const { db, update } = createUpdateDbMock([]);

      const caller = formRouter.createCaller(createCtx(db));

      await expectNotFound(caller.patch({ id: mockFormId, name: "Hijacked" }));
      expect(update).toHaveBeenCalledTimes(1);
    });
  });

  describe("delete", () => {
    it("deletes a form that belongs to the caller's organization", async () => {
      const { db, deleteMock, transaction } = createDeleteDbMock([mockForm]);

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.delete({ id: mockFormId });

      expect(result).toEqual(mockForm);
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(deleteMock).toHaveBeenCalledTimes(1);
    });

    it("returns NOT_FOUND and leaves files untouched for a form from another organization", async () => {
      const { db, deleteWhere, fileFindMany, fileUpdate } = createDeleteDbMock(
        [],
      );

      const caller = formRouter.createCaller(createCtx(db));

      await expectNotFound(caller.delete({ id: mockFormId }));

      const { values, columns } = collectCondition(
        deleteWhere.mock.calls[0]?.[0],
      );

      expect(columns).toContain("organizationId");
      expect(values).toContain(mockOrgId);
      expect(fileFindMany).not.toHaveBeenCalled();
      expect(fileUpdate).not.toHaveBeenCalled();
    });
  });

  describe("updateShowCustomEndScreenMessage", () => {
    it("updates a form that belongs to the caller's organization", async () => {
      const { db } = createUpdateDbMock([
        { ...mockForm, showCustomEndScreenMessage: true },
      ]);

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.updateShowCustomEndScreenMessage({
        formId: mockFormId,
        showCustomEndScreenMessage: true,
        customEndScreenMessage: "Thanks!",
      });

      expect(result.showCustomEndScreenMessage).toBe(true);
    });

    it("returns NOT_FOUND for a form from another organization", async () => {
      const { db } = createUpdateDbMock([]);

      const caller = formRouter.createCaller(createCtx(db));

      await expectNotFound(
        caller.updateShowCustomEndScreenMessage({
          formId: mockFormId,
          showCustomEndScreenMessage: true,
          customEndScreenMessage: "Hijacked",
        }),
      );
    });
  });

  describe("updateIsPublished", () => {
    it("creates v1 when opening a form that has no versions", async () => {
      const formRow = {
        ...mockForm,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        name: "Test form",
        overview: "Test overview",
        welcomeScreenTitle: "Welcome",
        welcomeScreenMessage: "Fill this in",
        welcomeScreenCTALabel: "Start",
        isPublished: false,
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
        isAIGenerated: false,
        showOrganizationName: false,
        organizationName: null,
        showOrganizationLogo: false,
        organizationLogoUrl: null,
        showCustomEndScreenMessage: false,
        customEndScreenMessage: null,
        formFieldsOrders: ["field_1"],
        endScreenCTAUrl: null,
        endScreenCTALabel: null,
        googleFormId: null,
        hiddenFields: [],
        answerCheckProvider: "none",
        labelSettings: {
          categoriesEnabled: false,
          categories: [],
        },
      };
      const field = {
        id: "field_1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        fieldName: "Name",
        fieldDescription: "Your name",
        fieldConfiguration: {
          inputType: "text",
          inputConfiguration: {},
        },
        formId: mockFormId,
      };
      const insertedVersions: any[] = [];

      const tx = {
        query: {
          formVersion: { findFirst: mock(async () => undefined) },
          form: {
            findFirst: mock(async () => ({ ...formRow, formFields: [field] })),
          },
        },
        insert: mock(() => ({
          values: (values: any) => {
            insertedVersions.push(values);
            return { onConflictDoNothing: mock(async () => undefined) };
          },
        })),
        update: mock(() => ({
          set: mock(() => ({
            where: mock(() => ({
              returning: mock(async () => [{ ...formRow, isPublished: true }]),
            })),
          })),
        })),
      };
      const db = {
        transaction: mock(async (callback: (tx: typeof tx) => unknown) =>
          callback(tx),
        ),
      };

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.updateIsPublished({
        formId: mockFormId,
        isPublished: true,
      });

      expect(result.isPublished).toBe(true);
      expect(insertedVersions).toHaveLength(1);
      expect(insertedVersions[0]?.versionNumber).toBe(1);
      expect(insertedVersions[0]?.snapshot.form.name).toBe("Test form");
    });

    it("does not create a version or change publishedAt when one already exists", async () => {
      const existingPublishedAt = new Date("2026-01-01T00:00:00.000Z");
      const formRow = {
        ...mockForm,
        isPublished: false,
        publishedAt: existingPublishedAt,
      };
      const insert = mock();
      const set = mock(() => ({
        where: mock(() => ({
          returning: mock(async () => [{ ...formRow, isPublished: true }]),
        })),
      }));
      const tx = {
        query: {
          formVersion: { findFirst: mock(async () => ({ id: "version_1" })) },
          form: { findFirst: mock() },
        },
        insert,
        update: mock(() => ({ set })),
      };
      const db = {
        transaction: mock(async (callback: (tx: typeof tx) => unknown) =>
          callback(tx),
        ),
      };

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.updateIsPublished({
        formId: mockFormId,
        isPublished: true,
      });

      expect(insert).not.toHaveBeenCalled();
      expect(tx.query.form.findFirst).not.toHaveBeenCalled();
      expect(set).toHaveBeenCalledWith({ isPublished: true });
      expect(result.publishedAt).toBe(existingPublishedAt);
    });

    it("does not modify versions when closing a form", async () => {
      const existingPublishedAt = new Date("2026-01-01T00:00:00.000Z");
      const formRow = {
        ...mockForm,
        isPublished: true,
        publishedAt: existingPublishedAt,
      };
      const insert = mock();
      const findVersion = mock(async () => ({ id: "version_1" }));
      const set = mock(() => ({
        where: mock(() => ({
          returning: mock(async () => [{ ...formRow, isPublished: false }]),
        })),
      }));
      const tx = {
        query: {
          formVersion: { findFirst: findVersion },
        },
        insert,
        update: mock(() => ({ set })),
      };
      const db = {
        transaction: mock(async (callback: (tx: typeof tx) => unknown) =>
          callback(tx),
        ),
      };

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.updateIsPublished({
        formId: mockFormId,
        isPublished: false,
      });

      expect(findVersion).not.toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
      expect(set).toHaveBeenCalledWith({ isPublished: false });
      expect(result.isPublished).toBe(false);
    });

    it("returns NOT_FOUND for a form from another organization", async () => {
      const { db } = createUpdateDbMock([]);

      const caller = formRouter.createCaller(createCtx(db));

      await expectNotFound(
        caller.updateIsPublished({ formId: mockFormId, isPublished: false }),
      );
    });
  });

  describe("getPublicStatus", () => {
    it("reports a closed form as not published", async () => {
      const findFirst = mock(async () => ({
        id: mockFormId,
        isPublished: false,
      }));

      const caller = formRouter.createCaller(
        createCtx({ query: { form: { findFirst } } }),
      );
      const result = await caller.getPublicStatus({ id: mockFormId });

      expect(result).toEqual({ id: mockFormId, isPublished: false });
    });
  });

  describe("form version org scoping", () => {
    function expectOrgScoped(condition: unknown) {
      const { values, columns } = collectCondition(condition);
      expect(columns).toContain("organizationId");
      expect(values).toContain(mockOrgId);
      expect(values).not.toContain(mockOtherOrgId);
    }

    it("getDraftWithFields returns nothing for another organization", async () => {
      const findFirst = mock(async () => undefined);
      const caller = formRouter.createCaller(
        createCtx({ query: { form: { findFirst } } }),
      );

      const result = await caller.getDraftWithFields({ id: mockFormId });

      expect(result).toBeUndefined();
      expectOrgScoped(findFirst.mock.calls[0]?.[0]?.where);
    });

    it("getPublishState throws NOT_FOUND for another organization", async () => {
      const findFirst = mock(async () => undefined);
      const caller = formRouter.createCaller(
        createCtx({ query: { form: { findFirst } } }),
      );

      await expectNotFound(caller.getPublishState({ formId: mockFormId }));
      expectOrgScoped(findFirst.mock.calls[0]?.[0]?.where);
    });

    it("getVersions throws NOT_FOUND for another organization", async () => {
      const findFirst = mock(async () => undefined);
      const caller = formRouter.createCaller(
        createCtx({ query: { form: { findFirst } } }),
      );

      await expectNotFound(caller.getVersions({ formId: mockFormId }));
      expectOrgScoped(findFirst.mock.calls[0]?.[0]?.where);
    });

    it("publish throws NOT_FOUND for another organization", async () => {
      const findFirst = mock(async () => undefined);
      const tx = {
        query: {
          form: { findFirst },
        },
      };
      const db = {
        transaction: mock(async (callback: (tx: typeof tx) => unknown) =>
          callback(tx),
        ),
      };
      const caller = formRouter.createCaller(createCtx(db));

      await expectNotFound(caller.publish({ formId: mockFormId }));
      expectOrgScoped(findFirst.mock.calls[0]?.[0]?.where);
    });
  });

  describe("updateLabelSettings", () => {
    const labelSettings = {
      categoriesEnabled: true,
      categories: [
        { id: "country", name: "Country", options: ["UK", "Canada"] },
      ],
    };

    it("saves custom categories for a form in the caller's organization", async () => {
      const { db, set } = createUpdateDbMock([{ ...mockForm, labelSettings }]);

      const caller = formRouter.createCaller(createCtx(db));
      const result = await caller.updateLabelSettings({
        formId: mockFormId,
        labelSettings,
      });

      expect(result.labelSettings).toEqual(labelSettings);
      expect(set).toHaveBeenCalledWith({ labelSettings });
    });

    it("returns NOT_FOUND for a form from another organization", async () => {
      const { db } = createUpdateDbMock([]);

      const caller = formRouter.createCaller(createCtx(db));

      await expectNotFound(
        caller.updateLabelSettings({ formId: mockFormId, labelSettings }),
      );
    });

    it("rejects more than three categories", async () => {
      const { db } = createUpdateDbMock([]);
      const caller = formRouter.createCaller(createCtx(db));

      await expect(
        caller.updateLabelSettings({
          formId: mockFormId,
          labelSettings: {
            categoriesEnabled: true,
            categories: [
              { id: "a", name: "A", options: ["1", "2"] },
              { id: "b", name: "B", options: ["1", "2"] },
              { id: "c", name: "C", options: ["1", "2"] },
              { id: "d", name: "D", options: ["1", "2"] },
            ],
          },
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });
  });
});
