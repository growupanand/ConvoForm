import { describe, expect, it, mock } from "bun:test";
import { backfillFormVersions } from "../src/formVersions/backfill";
import type { Form, FormField } from "../src/schema";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "../src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "../src/schema/forms/labelSettings";

function createForm(overrides: Partial<Form> = {}): Form {
  return {
    id: "form_1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Contact form",
    overview: "Tell us about yourself",
    welcomeScreenTitle: "Welcome",
    welcomeScreenMessage: "Fill this in",
    welcomeScreenCTALabel: "Start",
    isPublished: true,
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    userId: "user_1",
    organizationId: "org_1",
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
    labelSettings: DEFAULT_FORM_LABEL_SETTINGS,
    ...overrides,
  } as Form;
}

function createField(
  formId: string,
  overrides: Partial<FormField> = {},
): FormField {
  return {
    id: "field_1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    fieldName: "Name",
    fieldDescription: "Your name",
    fieldConfiguration: {
      inputType: "text",
      inputConfiguration: {},
    },
    formId,
    ...overrides,
  };
}

function collectCondition(condition: unknown) {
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

function createBackfillDb({
  pages,
  insertResults = [],
}: {
  pages: Array<Array<Record<string, unknown>>>;
  insertResults?: boolean[];
}) {
  const remainingPages = [...pages];
  const findMany = mock(async () => remainingPages.shift() ?? []);

  const values = mock((_values: Record<string, unknown>) => ({
    onConflictDoNothing: mock(() => ({
      returning: mock(async () => {
        const inserted = insertResults.shift() ?? false;
        return inserted ? [{ id: "version_1" }] : [];
      }),
    })),
  }));
  const insert = mock((_table: unknown) => ({ values }));

  return {
    db: {
      query: {
        form: { findMany },
      },
      insert,
    } as any,
    findMany,
    insert,
    values,
  };
}

function formWithRelations(
  formRow: Form,
  fields: FormField[],
  versions: Array<{ id: string }> = [],
  designs: Array<{
    screenType: string;
    backgroundColor: string;
    fontColor: string;
    useDefaultDesign: boolean;
    theme: unknown;
    createdAt: Date;
  }> = [],
) {
  return {
    ...formRow,
    formFields: fields,
    formDesigns: designs,
    formVersions: versions,
  };
}

describe("backfillFormVersions", () => {
  it("only selects open forms", async () => {
    const formRow = createForm();
    const field = createField(formRow.id);
    const { db, findMany } = createBackfillDb({
      pages: [[formWithRelations(formRow, [field])], []],
      insertResults: [true],
    });

    await backfillFormVersions(db);

    const { values, columns } = collectCondition(
      findMany.mock.calls[0]?.[0]?.where,
    );
    expect(columns).toContain("isPublished");
    expect(values).toContain(true);
  });

  it("creates exactly one v1 snapshot per open form", async () => {
    const publishedForm = createForm({ id: "form_a", name: "Form A" });
    const neverPublishedForm = createForm({
      id: "form_b",
      name: "Form B",
      publishedAt: null,
    });
    const publishedField = createField(publishedForm.id);
    const neverPublishedField = createField(neverPublishedForm.id, {
      id: "field_2",
    });

    const { db, values } = createBackfillDb({
      pages: [
        [
          formWithRelations(publishedForm, [publishedField]),
          formWithRelations(neverPublishedForm, [neverPublishedField]),
        ],
        [],
      ],
      insertResults: [true, true],
    });

    const result = await backfillFormVersions(db);

    expect(result).toEqual({ scanned: 2, created: 2, skipped: 0 });
    expect(values).toHaveBeenCalledTimes(2);

    const [firstInsert, secondInsert] = values.mock.calls.map(
      ([inserted]) => inserted,
    );

    const expectedFirstSnapshot = buildFormVersionSnapshot(
      publishedForm,
      [publishedField],
      [],
    );
    expect(firstInsert).toEqual(
      expect.objectContaining({
        formId: publishedForm.id,
        versionNumber: 1,
        publishedAt: publishedForm.publishedAt,
        publishedBy: publishedForm.userId,
        snapshot: expectedFirstSnapshot,
        snapshotHash: hashFormVersionSnapshot(expectedFirstSnapshot),
      }),
    );

    const expectedSecondSnapshot = buildFormVersionSnapshot(
      neverPublishedForm,
      [neverPublishedField],
      [],
    );
    expect(secondInsert).toEqual(
      expect.objectContaining({
        formId: neverPublishedForm.id,
        versionNumber: 1,
        publishedAt: neverPublishedForm.createdAt,
        publishedBy: neverPublishedForm.userId,
        snapshot: expectedSecondSnapshot,
        snapshotHash: hashFormVersionSnapshot(expectedSecondSnapshot),
      }),
    );
  });

  it("does nothing on a second run", async () => {
    const formRow = createForm();
    const field = createField(formRow.id);
    const { db, insert } = createBackfillDb({
      pages: [[formWithRelations(formRow, [field], [{ id: "version_1" }])], []],
    });

    const result = await backfillFormVersions(db);

    expect(result).toEqual({ scanned: 1, created: 0, skipped: 1 });
    expect(insert).not.toHaveBeenCalled();
  });

  it("counts a conflict as skipped", async () => {
    const formRow = createForm();
    const field = createField(formRow.id);
    const { db, insert } = createBackfillDb({
      pages: [[formWithRelations(formRow, [field])], []],
      insertResults: [false],
    });

    const result = await backfillFormVersions(db);

    expect(result).toEqual({ scanned: 1, created: 0, skipped: 1 });
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("inserts nothing in dry-run mode", async () => {
    const formRow = createForm();
    const field = createField(formRow.id);
    const { db, insert } = createBackfillDb({
      pages: [[formWithRelations(formRow, [field])], []],
    });
    const onWouldCreate = mock();

    const result = await backfillFormVersions(db, {
      dryRun: true,
      onWouldCreate,
    });

    expect(result).toEqual({ scanned: 1, created: 0, skipped: 1 });
    expect(insert).not.toHaveBeenCalled();
    expect(onWouldCreate).toHaveBeenCalledWith({
      id: formRow.id,
      name: formRow.name,
    });
  });
});
