import { describe, expect, it, mock } from "bun:test";
import type { Form, FormField } from "@convoform/db/src/schema";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "@convoform/db/src/schema/forms/labelSettings";
import { getOneFormWithFields } from "../src/actions/form/getOneFormWithFields";

mock.module("@convoform/analytics", () => ({
  analytics: {
    track: mock(async () => undefined),
  },
}));

const { createConversation } = await import(
  "../src/actions/conversation/createConversation"
);
const { getPublishedFormWithFields } = await import(
  "../src/actions/form/formVersionHelpers"
);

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
      fieldConfiguration: {
        inputType: "text",
        inputConfiguration: {},
      },
      formId: "form_1",
    },
    {
      id: "field_2",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Email",
      fieldDescription: "Your email",
      fieldConfiguration: {
        inputType: "text",
        inputConfiguration: {},
      },
      formId: "form_1",
    },
  ];
}

function createVersion(formRow: Form, fields: FormField[]) {
  const snapshot = JSON.parse(
    JSON.stringify(buildFormVersionSnapshot(formRow, fields)),
  ) as ReturnType<typeof buildFormVersionSnapshot>;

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

function createDb({
  formRow,
  liveFields,
  version,
}: {
  formRow: Form;
  liveFields: FormField[];
  version?: ReturnType<typeof createVersion>;
}) {
  const insertedConversations: any[] = [];

  return {
    db: {
      query: {
        form: {
          findFirst: mock(async () => ({ ...formRow, formFields: liveFields })),
        },
        formVersion: {
          findFirst: mock(async () => version),
        },
        formDesign: {
          findMany: mock(async () => []),
        },
      },
      insert: mock(() => ({
        values: (values: any) => ({
          returning: async () => {
            insertedConversations.push(values);
            return [
              {
                id: "conversation_1",
                createdAt: new Date(),
                updatedAt: new Date(),
                isInProgress: false,
                finishedAt: null,
                ...values,
              },
            ];
          },
        }),
      })),
    },
    insertedConversations,
  };
}

function createConversationInput(
  formRow: Form,
  fields: FormField[],
  formVersionId: string | null,
) {
  return {
    formId: formRow.id,
    formVersionId,
    name: "New Conversation",
    organizationId: formRow.organizationId,
    transcript: [],
    formFieldResponses: fields.map((field) => ({
      id: field.id,
      fieldName: field.fieldName,
      fieldDescription: field.fieldDescription,
      fieldValue: null,
      fieldConfiguration: field.fieldConfiguration,
    })),
    formOverview: formRow.overview,
    metaData: {},
  };
}

describe("conversation version pinning", () => {
  it("pins a respondent conversation to the published version", async () => {
    const formRow = createForm();
    const fields = createFields();
    const version = createVersion(formRow, fields);
    const { db, insertedConversations } = createDb({
      formRow,
      liveFields: fields,
      version,
    });

    const publishedForm = await getPublishedFormWithFields(formRow.id, {
      db,
    } as any);

    expect(publishedForm?.formVersionId).toBe(version.id);

    await createConversation(
      createConversationInput(
        formRow,
        fields,
        publishedForm?.formVersionId ?? null,
      ),
      { db } as any,
    );

    expect(insertedConversations[0]?.formVersionId).toBe(version.id);
  });

  it("leaves a draft-preview conversation unpinned", async () => {
    const formRow = createForm();
    const fields = createFields();
    const version = createVersion(formRow, fields);
    const { db, insertedConversations } = createDb({
      formRow,
      liveFields: fields,
      version,
    });

    const draftForm = await getOneFormWithFields(formRow.id, { db } as any);

    expect(draftForm?.formVersionId).toBeNull();

    await createConversation(
      createConversationInput(
        formRow,
        fields,
        draftForm?.formVersionId ?? null,
      ),
      { db } as any,
    );

    expect(insertedConversations[0]?.formVersionId).toBeNull();
  });
});
