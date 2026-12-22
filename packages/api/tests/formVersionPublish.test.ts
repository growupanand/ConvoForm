import { describe, expect, it, mock } from "bun:test";
import type { Form, FormField } from "@convoform/db/src/schema";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "@convoform/db/src/schema/forms/labelSettings";
import { publishFormVersion } from "../src/actions/form/publishFormVersion";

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
    formFieldsOrders: ["field_1", "field_2"],
    endScreenCTAUrl: null,
    endScreenCTALabel: null,
    googleFormId: null,
    hiddenFields: [],
    answerCheckProvider: "none",
    labelSettings: DEFAULT_FORM_LABEL_SETTINGS,
    ...overrides,
  } as Form;
}

function createFields(): FormField[] {
  return [
    {
      id: "field_1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Name",
      fieldDescription: "Your name",
      fieldConfiguration: { inputType: "text", inputConfiguration: {} },
      formId: "form_1",
    },
    {
      id: "field_2",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Email",
      fieldDescription: "Your email",
      fieldConfiguration: { inputType: "text", inputConfiguration: {} },
      formId: "form_1",
    },
  ];
}

type VersionRow = {
  id: string;
  formId: string;
  versionNumber: number;
  publishedAt: Date;
  publishedBy: string;
  snapshot: unknown;
  snapshotHash: string;
  createdAt: Date;
  updatedAt: Date;
};

function createDb({
  formRow = createForm(),
  fields = createFields(),
  designs = [],
  versions = [],
  failFirstInsert = false,
}: {
  formRow?: Form;
  fields?: FormField[];
  designs?: Array<{
    screenType: string;
    backgroundColor: string;
    fontColor: string;
    theme: unknown;
    createdAt: Date;
  }>;
  versions?: VersionRow[];
  failFirstInsert?: boolean;
}) {
  const versionsState = [...versions];
  let insertAttempts = 0;
  const insertedSnapshots: Array<{
    versionNumber: number;
    snapshot: any;
    snapshotHash: string;
  }> = [];
  const updatedFormSets: unknown[] = [];

  const insert = mock(() => ({
    values: (values: Omit<VersionRow, "id" | "createdAt" | "updatedAt">) => ({
      returning: async () => {
        insertAttempts++;

        if (failFirstInsert && insertAttempts === 1) {
          // Simulate a concurrent admin winning the same version number.
          const competitor: VersionRow = {
            id: "version_competitor",
            formId: formRow.id,
            versionNumber: (versionsState[0]?.versionNumber ?? 0) + 1,
            publishedAt: new Date("2026-01-02T00:00:00.000Z"),
            publishedBy: "user_2",
            snapshot: buildFormVersionSnapshot(
              formRow,
              fields.map((field) => ({
                ...field,
                fieldName: `${field.fieldName} competitor`,
              })),
            ),
            snapshotHash: "competitor-hash",
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          versionsState.unshift(competitor);
          throw {
            code: "23505",
            constraint: "form_version_number_unique",
          };
        }

        const row: VersionRow = {
          id: `version_${insertAttempts}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          publishedAt: new Date(),
          ...values,
        };
        versionsState.unshift(row);
        insertedSnapshots.push({
          versionNumber: row.versionNumber,
          snapshot: row.snapshot,
          snapshotHash: row.snapshotHash,
        });
        return [row];
      },
    }),
  }));

  const update = mock(() => ({
    set: (values: unknown) => {
      updatedFormSets.push(values);
      return { where: mock(async () => undefined) };
    },
  }));

  const findLatestVersion = mock(async () => versionsState[0]);

  const tx = {
    insert,
    update,
    query: {
      form: {
        findFirst: mock(async () => ({
          ...formRow,
          formFields: fields,
          formDesigns: designs,
        })),
      },
      formVersion: {
        findFirst: findLatestVersion,
      },
    },
  };

  const transaction = mock(async (callback: (tx: typeof tx) => unknown) =>
    callback(tx),
  );

  return {
    db: { transaction },
    transaction,
    findLatestVersion,
    insertedSnapshots,
    updatedFormSets,
  };
}

function createLatestVersion(
  formRow: Form,
  fields: FormField[],
  designs: Parameters<typeof buildFormVersionSnapshot>[2] = [],
): VersionRow {
  const snapshot = buildFormVersionSnapshot(formRow, fields, designs);
  return {
    id: "version_1",
    formId: formRow.id,
    versionNumber: 1,
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    publishedBy: "user_1",
    snapshot,
    snapshotHash: hashFormVersionSnapshot(snapshot),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

function createCtx(db: unknown) {
  return {
    db,
    userId: "user_1",
    orgId: "org_1",
    analytics: {
      track: mock(async () => undefined),
    },
  } as any;
}

describe("publishFormVersion", () => {
  it("publishes the next version with an exact snapshot", async () => {
    const formRow = createForm();
    const fields = createFields();
    const previousFields = fields.map((field) =>
      field.id === "field_1" ? { ...field, fieldName: "Old name" } : field,
    );
    const existingVersion = createLatestVersion(formRow, previousFields);
    const { db, insertedSnapshots, updatedFormSets } = createDb({
      formRow,
      fields,
      versions: [
        {
          ...existingVersion,
          versionNumber: 2,
          snapshotHash: "previous-hash",
        },
      ],
    });
    const ctx = createCtx(db);

    const result = await publishFormVersion(ctx, formRow.id);

    expect(result.versionNumber).toBe(3);
    expect(result.publishedBy).toBe("user_1");
    expect(result.publishedAt).toBeInstanceOf(Date);
    expect(insertedSnapshots).toHaveLength(1);
    expect(
      insertedSnapshots[0]?.snapshot.formFields.map((f: any) => f.id),
    ).toEqual(["field_1", "field_2"]);
    expect(insertedSnapshots[0]?.snapshotHash).toBe(
      hashFormVersionSnapshot(insertedSnapshots[0]?.snapshot),
    );
    expect(insertedSnapshots[0]?.versionNumber).toBe(3);
    expect(updatedFormSets[0]).toEqual(
      expect.objectContaining({ publishedAt: result.publishedAt }),
    );
    expect(ctx.analytics.track).toHaveBeenCalledWith(
      "form:publish",
      expect.any(Object),
    );
  });

  it("stores form designs in the published snapshot", async () => {
    const formRow = createForm();
    const fields = createFields();
    const theme = {
      buttonColor: "#2563EB",
      buttonTextColor: "#FFFFFF",
      accentColor: "#2563EB",
      cornerRadius: "pill" as const,
      fontSize: "medium" as const,
      presetId: null,
      brandColor: null,
    };
    const designs = [
      {
        screenType: "landing-screen",
        backgroundColor: "#FFFFFF",
        fontColor: "#111111",
        theme,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ];
    const existingVersion = createLatestVersion(formRow, fields);
    const { db, insertedSnapshots } = createDb({
      formRow,
      fields,
      designs,
      versions: [{ ...existingVersion, snapshotHash: "previous-hash" }],
    });

    await publishFormVersion(createCtx(db), formRow.id);

    expect(insertedSnapshots[0]?.snapshot.formDesigns).toEqual([
      expect.objectContaining({
        screenType: "landing-screen",
        backgroundColor: "#FFFFFF",
        fontColor: "#111111",
        theme,
      }),
    ]);
  });

  it("rejects a publish when the draft matches the latest version", async () => {
    const formRow = createForm();
    const fields = createFields();
    const existingVersion = createLatestVersion(formRow, fields);
    const { db, insertedSnapshots } = createDb({
      formRow,
      fields,
      versions: [existingVersion],
    });

    await expect(
      publishFormVersion(createCtx(db), formRow.id),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    expect(insertedSnapshots).toHaveLength(0);
  });

  it("retries with the next version number when a concurrent publish wins", async () => {
    const formRow = createForm();
    const fields = createFields();
    const previousFields = fields.map((field) =>
      field.id === "field_1" ? { ...field, fieldName: "Old name" } : field,
    );
    const existingVersion = createLatestVersion(formRow, previousFields);
    const { db, transaction } = createDb({
      formRow,
      fields,
      versions: [
        {
          ...existingVersion,
          versionNumber: 1,
          snapshotHash: "previous-hash",
        },
      ],
      failFirstInsert: true,
    });

    const result = await publishFormVersion(createCtx(db), formRow.id);

    expect(transaction).toHaveBeenCalledTimes(2);
    expect(result.versionNumber).toBe(3);
  });
});
