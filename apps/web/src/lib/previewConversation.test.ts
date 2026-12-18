import { describe, expect, it } from "bun:test";
import { DEFAULT_FORM_TONE, type FormField } from "@convoform/db/src/schema";
import {
  PREVIEW_MAX_TRANSCRIPT_MESSAGES,
  PreviewConversationError,
  applyPreviewDraftToForm,
  buildPreviewConversation,
  previewConversationStateSchema,
  previewDraftSchema,
  previewRequestSchema,
  resolvePreviewLanguage,
} from "./previewConversation";

function makeField(id: string, overrides: Partial<FormField> = {}): FormField {
  return {
    id,
    formId: "form_1",
    fieldName: `Field ${id}`,
    fieldDescription: `Description ${id}`,
    fieldConfiguration: {
      inputType: "text",
      inputConfiguration: {},
    },
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

function makeForm() {
  const fields = [
    makeField("field_1"),
    makeField("field_2", {
      fieldName: "Second field",
      fieldDescription: "Second description",
    }),
  ];

  return {
    id: "form_1",
    name: "Preview test form",
    overview: "Collect answers for the preview test.",
    tone: DEFAULT_FORM_TONE,
    welcomeScreenTitle: "Welcome",
    welcomeScreenMessage: "Fill this form",
    welcomeScreenCTALabel: "Start",
    isPublished: true,
    publishedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    organizationId: "org_1",
    userId: "user_1",
    isAIGenerated: false,
    showOrganizationName: false,
    showOrganizationLogo: false,
    organizationName: null,
    organizationLogoUrl: null,
    showCustomEndScreenMessage: false,
    customEndScreenMessage: null,
    formFieldsOrders: ["field_1", "field_2"],
    endScreenCTAUrl: null,
    endScreenCTALabel: null,
    googleFormId: null,
    hiddenFields: [],
    answerCheckProvider: "none" as const,
    labelSettings: { categoriesEnabled: false, categories: [] },
    defaultLanguage: "en" as const,
    enabledLanguages: ["hi" as const],
    translations: {},
    formVersionId: null,
    formFields: fields,
  };
}

describe("preview draft validation", () => {
  it("overlays unsaved copy, field patches, inline descriptions and order", () => {
    const effective = applyPreviewDraftToForm(makeForm(), {
      formDraft: {
        welcomeScreenTitle: "Draft title",
        overview: "Draft overview",
      },
      fieldDrafts: {
        field_1: {
          fieldName: "Renamed field",
          fieldDescription: "Sheet description",
          fieldConfiguration: {
            inputType: "rating",
            inputConfiguration: {
              maxRating: 5,
              requireConfirmation: false,
              iconType: "STAR",
            },
          },
        },
      },
      fieldDescriptionDrafts: {
        field_1: "Inline description",
        field_2: "Second inline description",
      },
      fieldOrderDraft: ["field_2", "field_1"],
    });

    expect(effective.welcomeScreenTitle).toBe("Draft title");
    expect(effective.overview).toBe("Draft overview");
    expect(effective.formFields.map((field) => field.id)).toEqual([
      "field_2",
      "field_1",
    ]);
    expect(effective.formFieldsOrders).toEqual(["field_2", "field_1"]);
    expect(effective.formFields[1]).toMatchObject({
      fieldName: "Renamed field",
      fieldDescription: "Sheet description",
      fieldConfiguration: { inputType: "rating" },
    });
  });

  it("overlays an unsaved tone of voice onto the preview form", () => {
    const effective = applyPreviewDraftToForm(makeForm(), {
      formDraft: {
        tone: { preset: "custom", customText: "Encouraging and calm" },
      },
      fieldDrafts: {},
      fieldDescriptionDrafts: {},
      fieldOrderDraft: null,
    });

    expect(effective.tone).toEqual({
      preset: "custom",
      customText: "Encouraging and calm",
    });

    expect(
      previewDraftSchema.safeParse({
        formDraft: {
          tone: { preset: "custom", customText: "x".repeat(101) },
        },
      }).success,
    ).toBe(false);
  });

  it("rejects unknown field ids in every draft slot", () => {
    const form = makeForm();

    expect(() =>
      applyPreviewDraftToForm(form, {
        formDraft: {},
        fieldDrafts: { missing: { fieldName: "Nope" } },
        fieldDescriptionDrafts: {},
        fieldOrderDraft: null,
      }),
    ).toThrow(PreviewConversationError);

    expect(() =>
      applyPreviewDraftToForm(form, {
        formDraft: {},
        fieldDrafts: {},
        fieldDescriptionDrafts: { missing: "Nope" },
        fieldOrderDraft: null,
      }),
    ).toThrow(PreviewConversationError);

    expect(() =>
      applyPreviewDraftToForm(form, {
        formDraft: {},
        fieldDrafts: {},
        fieldDescriptionDrafts: {},
        fieldOrderDraft: ["field_1", "missing"],
      }),
    ).toThrow(PreviewConversationError);
  });

  it("rejects malformed draft shapes with zod", () => {
    expect(
      previewDraftSchema.safeParse({
        formDraft: { welcomeScreenTitle: "x".repeat(301) },
      }).success,
    ).toBe(false);
    expect(
      previewDraftSchema.safeParse({
        fieldDrafts: { field_1: { fieldConfiguration: { inputType: "nope" } } },
      }).success,
    ).toBe(false);
    expect(previewDraftSchema.safeParse({ unexpected: true }).success).toBe(
      false,
    );
  });
});

describe("preview language resolution", () => {
  it("defaults to the form language and accepts enabled languages", () => {
    const form = makeForm();
    expect(resolvePreviewLanguage(undefined, form)).toBe("en");
    expect(resolvePreviewLanguage("hi-IN", form)).toBe("hi");
  });

  it("rejects disabled or unknown languages", () => {
    const form = makeForm();
    expect(() => resolvePreviewLanguage("fr", form)).toThrow(
      PreviewConversationError,
    );
  });
});

describe("preview conversation state rebuilding", () => {
  it("rebuilds a new preview conversation from the effective server form", () => {
    const effectiveForm = applyPreviewDraftToForm(makeForm(), {
      formDraft: {
        overview: "Draft overview",
        tone: { preset: "friendly", customText: "" },
      },
      fieldDrafts: {
        field_1: { fieldDescription: "Draft first description" },
      },
      fieldDescriptionDrafts: {},
      fieldOrderDraft: ["field_2", "field_1"],
    });
    const now = new Date("2026-01-01T00:00:00Z");
    const conversation = buildPreviewConversation({
      form: effectiveForm,
      language: "hi",
      now,
    });

    expect(conversation.id.startsWith("preview-")).toBe(true);
    expect(conversation.channelType).toBeNull();
    expect(conversation.metaData).toEqual({
      isOwnerPreview: true,
      language: "hi",
    });
    expect(conversation.formOverview).toBe("Draft overview");
    expect(conversation.form.tone).toEqual({
      preset: "friendly",
      customText: "",
    });
    expect(conversation.currentFieldId).toBeNull();
    expect(conversation.formFieldResponses.map((field) => field.id)).toEqual([
      "field_2",
      "field_1",
    ]);
    expect(conversation.formFieldResponses[1]?.fieldDescription).toBe(
      "Draft first description",
    );
    expect(
      conversation.formFieldResponses.every(
        (field) => field.fieldValue === null,
      ),
    ).toBe(true);
    // Field definitions are stripped from the embedded form snapshot.
    expect("formFields" in conversation.form).toBe(false);
  });

  it("restores runtime state without trusting client form definitions", () => {
    const form = makeForm();
    const conversation = buildPreviewConversation({
      form,
      language: "en",
      state: {
        formId: "form_1",
        transcript: [
          { role: "assistant", content: "What is your name?" },
          { role: "user", content: "Ada" },
        ],
        fieldValue: { field_1: "Ada", field_2: null },
        currentFieldId: "field_2",
        finishedAt: null,
        metaData: { language: "en" },
      },
    });

    expect(conversation.transcript).toHaveLength(2);
    expect(conversation.currentFieldId).toBe("field_2");
    expect(conversation.formFieldResponses[0]?.fieldValue).toBe("Ada");
    expect(conversation.formFieldResponses[1]?.fieldValue).toBeNull();
    expect(conversation.isInProgress).toBe(true);
    expect(conversation.metaData).toEqual({
      isOwnerPreview: true,
      language: "en",
    });
  });

  it("marks a finished state as complete", () => {
    const conversation = buildPreviewConversation({
      form: makeForm(),
      language: "en",
      state: {
        formId: "form_1",
        transcript: [],
        fieldValue: { field_1: "Ada", field_2: "Grace" },
        currentFieldId: null,
        finishedAt: "2026-01-01T00:00:00.000Z",
        metaData: {},
      },
    });

    expect(conversation.finishedAt).toEqual(new Date("2026-01-01T00:00:00Z"));
    expect(conversation.isInProgress).toBe(false);
  });

  it("rejects mismatched form ids and unknown field ids", () => {
    const form = makeForm();
    const baseState = {
      formId: "other_form",
      transcript: [],
      fieldValue: {},
      currentFieldId: null,
      finishedAt: null,
      metaData: {},
    };

    expect(() =>
      buildPreviewConversation({
        form,
        language: "en",
        state: baseState,
      }),
    ).toThrow(PreviewConversationError);

    expect(() =>
      buildPreviewConversation({
        form,
        language: "en",
        state: {
          ...baseState,
          formId: "form_1",
          fieldValue: { missing: "answer" },
        },
      }),
    ).toThrow(PreviewConversationError);

    expect(() =>
      buildPreviewConversation({
        form,
        language: "en",
        state: {
          ...baseState,
          formId: "form_1",
          currentFieldId: "missing",
        },
      }),
    ).toThrow(PreviewConversationError);
  });

  it("keeps a JSON null finishedAt as null when parsing state", () => {
    const parsed = previewConversationStateSchema.parse({
      formId: "form_1",
      transcript: [],
      fieldValue: {},
      currentFieldId: "field_1",
      finishedAt: null,
      metaData: {},
    });
    expect(parsed.finishedAt).toBeNull();
  });

  it("caps transcript size and rejects client form fields", () => {
    const oversizedTranscript = Array.from(
      { length: PREVIEW_MAX_TRANSCRIPT_MESSAGES + 1 },
      () => ({ role: "user" as const, content: "hello" }),
    );
    const body = {
      type: "existing",
      formId: "form_1",
      answerText: "Ada",
      state: {
        formId: "form_1",
        transcript: oversizedTranscript,
        fieldValue: {},
        currentFieldId: "field_1",
        finishedAt: null,
        metaData: {},
      },
    };

    expect(previewRequestSchema.safeParse(body).success).toBe(false);

    const withClientForm = {
      type: "existing",
      formId: "form_1",
      answerText: "Ada",
      state: {
        formId: "form_1",
        transcript: [],
        fieldValue: {},
        currentFieldId: "field_1",
        finishedAt: null,
        metaData: {},
        form: { organizationId: "evil" },
      },
    };
    expect(previewRequestSchema.safeParse(withClientForm).success).toBe(false);
  });
});
