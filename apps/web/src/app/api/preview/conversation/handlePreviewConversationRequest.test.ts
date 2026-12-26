import { describe, expect, it, mock } from "bun:test";
import { createByokSession } from "@convoform/ai";
import { analytics } from "@convoform/analytics";
import type { FormField } from "@convoform/db/src/schema";
import {
  DEFAULT_FORM_TONE,
  repeatableGroupInputConfigSchema,
} from "@convoform/db/src/schema";
import { RateLimitError } from "@convoform/rate-limiter";

process.env.AI_API_KEY ??= "preview-test-ai-key";
process.env.CONVERSATION_MODEL ??= "openai:gpt-4o-mini";
process.env.DATABASE_URL ??= "postgresql://localhost/test";

const { handlePreviewConversationRequest } = await import(
  "./handlePreviewConversationRequest"
);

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
    makeField("group_field", {
      fieldName: "Contacts",
      fieldDescription: "Add the people we should contact",
      fieldConfiguration: {
        inputType: "repeatableGroup",
        inputConfiguration: repeatableGroupInputConfigSchema.parse({
          childFields: [{ name: "Name", inputType: "text" }],
          minEntries: 1,
          maxEntries: 2,
        }),
      },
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
    formFieldsOrders: ["field_1", "group_field"],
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

function createDeps(overrides: Record<string, unknown> = {}) {
  return {
    getSession: mock(async () => ({ user: { id: "user_1" } })),
    isFormOrganizationMember: mock(async () => true),
    getForm: mock(async () => ({ form: makeForm(), byok: null })),
    enforceRateLimit: mock(async () => undefined),
    ...overrides,
  };
}

function buildRequest(body: unknown) {
  return new Request("http://localhost/api/preview/conversation", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validState(overrides: Record<string, unknown> = {}) {
  return {
    formId: "form_1",
    transcript: [],
    fieldValue: {},
    currentFieldId: "field_1",
    finishedAt: null,
    metaData: {},
    ...overrides,
  };
}

describe("preview conversation route auth", () => {
  it("returns 401 when signed out", async () => {
    const deps = createDeps({
      getSession: mock(async () => null),
    });

    const response = await handlePreviewConversationRequest(
      buildRequest({ type: "new", formId: "form_1" }),
      deps,
    );

    expect(response.status).toBe(401);
    expect(deps.getForm).not.toHaveBeenCalled();
    expect(deps.enforceRateLimit).not.toHaveBeenCalled();
  });

  it("returns 403 for a non-member and does not consume rate limit", async () => {
    const deps = createDeps({
      isFormOrganizationMember: mock(async () => false),
    });

    const response = await handlePreviewConversationRequest(
      buildRequest({ type: "new", formId: "form_1" }),
      deps,
    );

    expect(response.status).toBe(403);
    expect(deps.isFormOrganizationMember).toHaveBeenCalledWith(
      "org_1",
      "user_1",
    );
    expect(deps.enforceRateLimit).not.toHaveBeenCalled();
  });

  it("returns 429 when the editor preview limit is exceeded", async () => {
    const deps = createDeps({
      enforceRateLimit: mock(async () => {
        throw new RateLimitError(
          "Rate limit exceeded. Try again in 1 minutes.",
          Date.now() + 60_000,
        );
      }),
    });

    const response = await handlePreviewConversationRequest(
      buildRequest({ type: "new", formId: "form_1" }),
      deps,
    );

    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.nonFieldError).toContain("Rate limit");
  });

  it("enforces the shared per-user limit and answers repeatable groups without AI", async () => {
    const deps = createDeps();

    const response = await handlePreviewConversationRequest(
      buildRequest({
        type: "question",
        formId: "form_1",
        fieldId: "group_field",
        language: "hi",
      }),
      deps,
    );

    expect(response.status).toBe(200);
    expect(deps.enforceRateLimit).toHaveBeenCalledWith("user_1");
    const body = await response.json();
    expect(body.question).toContain("Contacts");
    expect(body.question).toContain("Add the people we should contact");
  });

  it("validates the switchLanguage target language and state", async () => {
    const disabledLanguage = await handlePreviewConversationRequest(
      buildRequest({
        type: "switchLanguage",
        formId: "form_1",
        language: "fr",
        state: validState({
          currentFieldId: "group_field",
          metaData: { language: "en" },
        }),
      }),
      createDeps(),
    );
    expect(disabledLanguage.status).toBe(400);

    const mismatchedState = await handlePreviewConversationRequest(
      buildRequest({
        type: "switchLanguage",
        formId: "form_1",
        language: "hi",
        state: validState({ formId: "other_form" }),
      }),
      createDeps(),
    );
    expect(mismatchedState.status).toBe(400);
  });

  it("returns 404 when the form does not exist", async () => {
    const deps = createDeps({
      getForm: mock(async () => undefined),
    });

    const response = await handlePreviewConversationRequest(
      buildRequest({ type: "new", formId: "missing_form" }),
      deps,
    );

    expect(response.status).toBe(404);
  });
});

describe("preview conversation with the organization's own AI key", () => {
  it("asks the question on that key", async () => {
    const originalFetch = globalThis.fetch;
    const originalMock = process.env.E2E_MOCK_LLM;
    const originalCreateTracedModel = analytics.createTracedModel;
    process.env.E2E_MOCK_LLM = "";
    // Other test files mock `analytics` without this method.
    analytics.createTracedModel = (model) => model;
    const authorizations: Array<string | null> = [];
    globalThis.fetch = mock(async (_input, init) => {
      authorizations.push(new Headers(init?.headers).get("authorization"));
      const chunk = {
        id: "1",
        created: 1,
        model: "org-model",
        choices: [
          {
            index: 0,
            delta: { content: "Own question?" },
            finish_reason: "stop",
          },
        ],
      };
      return new Response(
        `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } },
      );
    }) as unknown as typeof fetch;

    const byok = createByokSession(
      {
        organizationId: "org_1",
        credentials: [
          {
            id: "credential_1",
            organizationId: "org_1",
            provider: "openai",
            baseUrl: null,
            accountId: null,
            encryptedSecret: "ciphertext",
            iv: "iv",
            wrappedDataKey: "wrapped",
            keyVersion: 1,
            consecutiveFailures: 0,
          },
        ],
        settings: {
          chatCredentialId: "credential_1",
          chatModel: "org-model",
          decisionsCredentialId: null,
          decisionsModel: null,
          backgroundCredentialId: null,
          backgroundModel: null,
        },
      },
      {
        decryptSecret: async () => "sk-fake-preview-key",
        reserveFallback: async () => false,
        recordFailure: async () => undefined,
        resetFailures: async () => undefined,
      },
    );

    try {
      const deps = createDeps({
        getForm: mock(async () => ({ form: makeForm(), byok })),
      });
      const question = await handlePreviewConversationRequest(
        buildRequest({
          type: "question",
          formId: "form_1",
          fieldId: "field_1",
        }),
        deps,
      );
      expect((await question.json()).question).toBe("Own question?");

      const conversation = await handlePreviewConversationRequest(
        buildRequest({ type: "new", formId: "form_1" }),
        deps,
      );
      expect(await conversation.text()).toContain("Own question?");
      expect(authorizations).toEqual([
        "Bearer sk-fake-preview-key",
        "Bearer sk-fake-preview-key",
      ]);
    } finally {
      globalThis.fetch = originalFetch;
      analytics.createTracedModel = originalCreateTracedModel;
      process.env.E2E_MOCK_LLM = originalMock;
    }
  });
});

describe("preview conversation request validation", () => {
  it("rejects unknown draft field ids with 400", async () => {
    const response = await handlePreviewConversationRequest(
      buildRequest({
        type: "question",
        formId: "form_1",
        fieldId: "field_1",
        draft: {
          formDraft: {},
          fieldDrafts: { missing: { fieldName: "Nope" } },
          fieldDescriptionDrafts: {},
          fieldOrderDraft: null,
        },
      }),
      createDeps(),
    );

    expect(response.status).toBe(400);
  });

  it("rejects a state for another form with 400", async () => {
    const response = await handlePreviewConversationRequest(
      buildRequest({
        type: "existing",
        formId: "form_1",
        answerText: "Ada",
        state: validState({ formId: "other_form" }),
      }),
      createDeps(),
    );

    expect(response.status).toBe(400);
  });

  it("rejects unknown field ids and missing current field ids in state", async () => {
    const unknownFieldResponse = await handlePreviewConversationRequest(
      buildRequest({
        type: "existing",
        formId: "form_1",
        answerText: "Ada",
        state: validState({ fieldValue: { missing: "answer" } }),
      }),
      createDeps(),
    );
    expect(unknownFieldResponse.status).toBe(400);

    const missingCurrentFieldResponse = await handlePreviewConversationRequest(
      buildRequest({
        type: "existing",
        formId: "form_1",
        answerText: "Ada",
        state: validState({ currentFieldId: null }),
      }),
      createDeps(),
    );
    expect(missingCurrentFieldResponse.status).toBe(400);
  });

  it("rejects oversized transcripts, oversized answers, and client form definitions", async () => {
    const oversizedTranscript = await handlePreviewConversationRequest(
      buildRequest({
        type: "existing",
        formId: "form_1",
        answerText: "Ada",
        state: validState({
          transcript: Array.from({ length: 101 }, () => ({
            role: "user",
            content: "hello",
          })),
        }),
      }),
      createDeps(),
    );
    expect(oversizedTranscript.status).toBe(400);

    const oversizedAnswer = await handlePreviewConversationRequest(
      buildRequest({
        type: "existing",
        formId: "form_1",
        answerText: "a".repeat(20_001),
        state: validState(),
      }),
      createDeps(),
    );
    expect(oversizedAnswer.status).toBe(400);

    const withClientForm = await handlePreviewConversationRequest(
      buildRequest({
        type: "existing",
        formId: "form_1",
        answerText: "Ada",
        state: validState({ form: { organizationId: "evil" } }),
      }),
      createDeps(),
    );
    expect(withClientForm.status).toBe(400);
  });

  it("rejects oversized payloads and languages not enabled on the form", async () => {
    const oversizedBodyRequest = new Request(
      "http://localhost/api/preview/conversation",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "new",
          formId: "form_1",
          draft: { formDraft: { overview: "a".repeat(300 * 1024) } },
        }),
      },
    );
    const oversizedBody = await handlePreviewConversationRequest(
      oversizedBodyRequest,
      createDeps(),
    );
    expect(oversizedBody.status).toBe(400);

    const invalidLanguage = await handlePreviewConversationRequest(
      buildRequest({ type: "new", formId: "form_1", language: "fr" }),
      createDeps(),
    );
    expect(invalidLanguage.status).toBe(400);
  });
});
