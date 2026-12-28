import { describe, expect, it, mock } from "bun:test";
import type { Form, FormField } from "@convoform/db/src/schema";
import { form, formField, formVersion } from "@convoform/db/src/schema";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "@convoform/db/src/schema/forms/labelSettings";
import { z } from "zod/v4";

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

mock.module("@convoform/ai", () => ({
  generateFormFields: mock(),
  generateFormFieldsOutputSchema: z.object({}),
  generateFormMetadata: mock(),
  generateFormMetadataOutputSchema: z.object({}),
}));

import { DEFAULT_FORM_DESIGN } from "@convoform/db/src/schema/formDesigns/constants";
import { FORM_SECTIONS_ENUMS_VALUES } from "@convoform/db/src/schema/formDesigns/constants";
import { createForm } from "../src/actions/form/createForm";
import { getFormPublishState } from "../src/actions/form/formVersionHelpers";
import { aiFormGenerationRouter } from "../src/router/aiFormGeneration";

function createSavedForm(overrides: Partial<Form> = {}): Form {
  return {
    id: "form_123",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Test form",
    overview: "Test overview",
    welcomeScreenTitle: "Welcome",
    welcomeScreenMessage: "Fill this in",
    welcomeScreenCTALabel: "Start",
    isPublished: true,
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    userId: "user_123",
    organizationId: "org_123",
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

function createSavedFields(formId: string): FormField[] {
  return [
    {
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
    },
  ];
}

function createCreationDb({
  savedForm,
  savedFields,
}: {
  savedForm: Form;
  savedFields: FormField[];
}) {
  const insertCalls: Array<{ table: unknown; values: any }> = [];
  const updateSets: any[] = [];

  const insert = mock((table: unknown) => ({
    values: (values: any) => {
      insertCalls.push({ table, values });

      return {
        returning: async () => {
          if (table === form) {
            return [savedForm];
          }
          if (table === formField) {
            return savedFields;
          }
          return [];
        },
        onConflictDoNothing: () => ({
          returning: async () => [],
        }),
      };
    },
  }));

  const update = mock(() => ({
    set: (values: any) => {
      updateSets.push(values);
      return {
        where: mock(() => ({
          returning: async () => [savedForm],
        })),
      };
    },
  }));

  const tx = { insert, update };

  return {
    db: {
      insert,
      update,
      transaction: mock(async (callback: (tx: typeof tx) => unknown) =>
        callback(tx),
      ),
    },
    insertCalls,
    insert,
    updateSets,
  };
}

function versionInsert(insertCalls: Array<{ table: unknown; values: any }>) {
  const call = insertCalls.find(({ table }) => table === formVersion);
  if (!call) {
    throw new Error("FormVersion was not inserted");
  }
  return call.values;
}

function createDefaultDesigns(formRow: Form) {
  return FORM_SECTIONS_ENUMS_VALUES.map((screenType) => ({
    formId: formRow.id,
    organizationId: formRow.organizationId,
    screenType,
    ...DEFAULT_FORM_DESIGN,
    theme: null,
  }));
}

function expectVersionMatchesForm(
  versionValues: any,
  formRow: Form,
  fields: FormField[],
) {
  const expectedSnapshot = buildFormVersionSnapshot(
    {
      ...formRow,
      formFieldsOrders: fields.map((field) => field.id),
    },
    fields,
    createDefaultDesigns(formRow),
  );

  expect(versionValues).toEqual(
    expect.objectContaining({
      formId: formRow.id,
      versionNumber: 1,
      publishedBy: formRow.userId,
      snapshot: expectedSnapshot,
      snapshotHash: hashFormVersionSnapshot(expectedSnapshot),
    }),
  );
}

describe("form version creation", () => {
  it("creates v1 when createForm creates a published form", async () => {
    const savedForm = createSavedForm();
    const savedFields = createSavedFields(savedForm.id);
    const { db, insertCalls } = createCreationDb({ savedForm, savedFields });

    await createForm(
      {
        db,
        userId: savedForm.userId,
        analytics: { track: mock(async () => undefined) } as any,
      },
      {
        organizationId: savedForm.organizationId,
        name: savedForm.name,
        overview: savedForm.overview,
        welcomeScreenTitle: savedForm.welcomeScreenTitle,
        welcomeScreenMessage: savedForm.welcomeScreenMessage,
        welcomeScreenCTALabel: savedForm.welcomeScreenCTALabel,
        isPublished: true,
        isAIGenerated: false,
        formFields: [
          {
            fieldName: "Name",
            fieldDescription: "Your name",
            fieldConfiguration: {
              inputType: "text",
              inputConfiguration: {},
            },
          },
        ],
        formFieldsOrders: [],
      } as any,
    );

    const versionValues = versionInsert(insertCalls);
    expect(
      insertCalls.filter(({ table }) => table === formVersion),
    ).toHaveLength(1);
    expectVersionMatchesForm(versionValues, savedForm, savedFields);
    expect(versionValues.publishedAt).toEqual(savedForm.publishedAt);

    const publishState = await getFormPublishState(
      {
        db: {
          query: {
            form: {
              findFirst: mock(async () => ({
                ...savedForm,
                formFields: savedFields,
                formDesigns: createDefaultDesigns(savedForm),
              })),
            },
            formVersion: {
              findFirst: mock(async () => ({
                id: "version_1",
                versionNumber: 1,
                publishedAt: savedForm.publishedAt,
                publishedBy: savedForm.userId,
                snapshotHash: versionValues.snapshotHash,
              })),
            },
          },
        } as any,
        orgId: savedForm.organizationId,
        orgRole: "owner",
      },
      savedForm.id,
    );

    expect(publishState.hasUnpublishedChanges).toBe(false);
  });

  it("creates v1 when AI form generation creates a form", async () => {
    const savedForm = createSavedForm({ isAIGenerated: true });
    const savedFields = createSavedFields(savedForm.id);
    const { db, insertCalls } = createCreationDb({ savedForm, savedFields });

    const caller = aiFormGenerationRouter.createCaller({
      db,
      auth: {
        userId: savedForm.userId,
        orgId: savedForm.organizationId,
        orgRole: "owner",
      },
      user: {},
      analytics: { track: mock(async () => undefined) },
    } as any);

    const result = await caller.createFormFromFields({
      formName: savedForm.name,
      formDescription: savedForm.overview,
      welcomeScreenTitle: savedForm.welcomeScreenTitle,
      welcomeScreenMessage: savedForm.welcomeScreenMessage,
      endingMessage: "",
      selectedFields: [
        {
          fieldName: "Name",
          fieldDescription: "Your name",
          fieldConfiguration: {
            inputType: "text",
            inputConfiguration: {},
          },
        },
      ],
    });

    expect(result.success).toBe(true);

    const versionValues = versionInsert(insertCalls);
    expect(
      insertCalls.filter(({ table }) => table === formVersion),
    ).toHaveLength(1);
    expectVersionMatchesForm(versionValues, savedForm, savedFields);
    expect(versionValues.publishedAt).toEqual(savedForm.publishedAt);
  });
});
