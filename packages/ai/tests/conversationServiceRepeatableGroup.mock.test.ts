import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type {
  CoreConversation,
  FormFieldResponses,
  RepeatableGroupInputConfig,
} from "@convoform/db/src/schema";
import { E2E_MOCK_QUESTION } from "../src/e2eMockLanguageModel";
import { ConversationManager } from "../src/managers/conversationManager";
import { buildCollectedFieldsContextPrompt } from "../src/prompts/promptHelpers";
import { ConversationService } from "../src/services/conversationService";

const GROUP_FIELD_ID = "field_group_1";

const CONTACTS_CONFIG: RepeatableGroupInputConfig = {
  childFields: [
    { name: "Name", inputType: "text" },
    { name: "Phone", inputType: "phone", requireCountryCode: true },
    { name: "Email", inputType: "email" },
  ],
  minEntries: 1,
  maxEntries: 4,
  preset: "contacts",
};

function createMockForm(overrides: Partial<CoreConversation["form"]> = {}) {
  return {
    id: "form_test_abc",
    name: "Referral form",
    overview: "Collect referral leads",
    welcomeScreenTitle: "Welcome",
    welcomeScreenMessage: "Please share your referrals",
    welcomeScreenCTALabel: "Start",
    isPublished: true,
    organizationId: "org_test_123",
    createdAt: new Date(),
    updatedAt: new Date(),
    publishedAt: null,
    showOrganizationName: false,
    showOrganizationLogo: false,
    showCustomEndScreenMessage: false,
    customEndScreenMessage: null,
    formFieldsOrders: [GROUP_FIELD_ID],
    endScreenCTAUrl: null,
    endScreenCTALabel: null,
    answerCheckProvider: "none",
    ...overrides,
  };
}

function createGroupConversation(
  config: RepeatableGroupInputConfig = CONTACTS_CONFIG,
  overrides: Partial<CoreConversation> = {},
): CoreConversation {
  return {
    id: "conv_group_test",
    name: "Test Conversation",
    transcript: [],
    formFieldResponses: [
      {
        id: GROUP_FIELD_ID,
        fieldName: "Referral contacts",
        fieldDescription: "Add the people you are referring",
        fieldConfiguration: {
          inputType: "repeatableGroup",
          inputConfiguration: config,
        },
        fieldValue: null,
      },
    ],
    formOverview: "Referral form",
    formId: "form_test_abc",
    organizationId: "org_test_123",
    finishedAt: null,
    isInProgress: true,
    metaData: {},
    currentFieldId: GROUP_FIELD_ID,
    createdAt: new Date(),
    updatedAt: new Date(),
    channelType: null,
    channelSenderId: null,
    form: createMockForm(),
    ...overrides,
  } as CoreConversation;
}

async function consumeTextDeltas(
  stream: AsyncIterable<unknown>,
): Promise<string> {
  let text = "";

  for await (const chunk of stream) {
    if (
      typeof chunk === "object" &&
      chunk !== null &&
      "type" in chunk &&
      (chunk as { type: string }).type === "text-delta" &&
      "delta" in chunk
    ) {
      text += (chunk as { delta: string }).delta;
    }
  }

  return text;
}

function getGroupField(conversation: CoreConversation) {
  return conversation.formFieldResponses[0];
}

describe("ConversationService repeatable group", () => {
  const previousE2eMock = process.env.E2E_MOCK_LLM;

  beforeEach(() => {
    process.env.E2E_MOCK_LLM = "1";
  });

  afterEach(() => {
    if (previousE2eMock === undefined) {
      process.env.E2E_MOCK_LLM = undefined;
    } else {
      process.env.E2E_MOCK_LLM = previousE2eMock;
    }
  });

  it("stores a web JSON answer as the same entries array and completes", async () => {
    const entries = [
      {
        Name: "Rahul",
        Phone: "+91 98765 43210",
        Email: "rahul@example.com",
      },
    ];
    const conversation = createGroupConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_1");

    const stream = await service.process(
      JSON.stringify(entries),
      GROUP_FIELD_ID,
    );
    await consumeTextDeltas(stream);

    const updated = manager.getConversation();
    const groupField = getGroupField(updated);

    expect(JSON.parse(groupField?.fieldValue ?? "null")).toEqual(entries);
    expect(
      updated.transcript.some(
        (message) =>
          message.role === "user" &&
          message.content ===
            "Name: Rahul, Phone: +91 98765 43210, Email: rahul@example.com",
      ),
    ).toBe(true);
    expect(updated.finishedAt).not.toBeNull();
    expect(updated.isInProgress).toBe(false);
  });

  it("parses channel text into the same JSON entries array", async () => {
    const channelAnswer = [
      "Rahul, +91 98765 43210, rahul@example.com",
      "Priya, +91 98765 43211, priya@example.com",
    ].join("\n");
    const conversation = createGroupConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_2");

    const stream = await service.process(channelAnswer, GROUP_FIELD_ID);
    await consumeTextDeltas(stream);

    const groupField = getGroupField(manager.getConversation());

    expect(JSON.parse(groupField?.fieldValue ?? "null")).toEqual([
      {
        Name: "Rahul",
        Phone: "+91 98765 43210",
        Email: "rahul@example.com",
      },
      {
        Name: "Priya",
        Phone: "+91 98765 43211",
        Email: "priya@example.com",
      },
    ]);
  });

  it("re-asks a fixed channel instruction instead of calling the AI for the group question", async () => {
    const conversation = createGroupConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_3");

    const stream = await service.initialize();
    const question = await consumeTextDeltas(stream);

    expect(question).toContain("one entry per line");
    expect(question).toContain("Name, Phone, Email");
    expect(question).toContain("+91 98765 43210");
    expect(question).not.toBe(E2E_MOCK_QUESTION);
    expect(
      manager
        .getConversation()
        .transcript.some((entry) => entry.content === question),
    ).toBe(true);
  });

  it("rejects a line with the wrong number of values and saves nothing", async () => {
    const conversation = createGroupConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_4");

    const stream = await service.process(
      "Rahul, rahul@example.com",
      GROUP_FIELD_ID,
    );
    const reprompt = await consumeTextDeltas(stream);
    const updated = manager.getConversation();

    expect(reprompt).toContain("Line 1 needs 3 values");
    expect(getGroupField(updated)?.fieldValue).toBeNull();
    expect(updated.finishedAt).toBeNull();
    expect(updated.isInProgress).toBe(true);
  });

  it("rejects an invalid email and saves nothing", async () => {
    const conversation = createGroupConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_5");

    const stream = await service.process(
      "Rahul, +91 98765 43210, not-an-email",
      GROUP_FIELD_ID,
    );
    const reprompt = await consumeTextDeltas(stream);

    expect(reprompt).toContain("Enter a valid email address");
    expect(getGroupField(manager.getConversation())?.fieldValue).toBeNull();
  });

  it("rejects an invalid phone and saves nothing", async () => {
    const conversation = createGroupConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_6");

    const stream = await service.process(
      "Rahul, call me, rahul@example.com",
      GROUP_FIELD_ID,
    );
    const reprompt = await consumeTextDeltas(stream);

    expect(reprompt).toContain("Enter a valid phone number");
    expect(getGroupField(manager.getConversation())?.fieldValue).toBeNull();
  });

  it("rejects fewer entries than the minimum", async () => {
    const conversation = createGroupConversation({
      ...CONTACTS_CONFIG,
      minEntries: 2,
    });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_7");

    const stream = await service.process(
      "Rahul, +91 98765 43210, rahul@example.com",
      GROUP_FIELD_ID,
    );
    const reprompt = await consumeTextDeltas(stream);

    expect(reprompt).toContain("Add at least 2 entries");
    expect(getGroupField(manager.getConversation())?.fieldValue).toBeNull();
  });

  it("rejects more entries than the maximum", async () => {
    const conversation = createGroupConversation({
      ...CONTACTS_CONFIG,
      maxEntries: 1,
    });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_8");

    const stream = await service.process(
      [
        "Rahul, +91 98765 43210, rahul@example.com",
        "Priya, +91 98765 43211, priya@example.com",
      ].join("\n"),
      GROUP_FIELD_ID,
    );
    const reprompt = await consumeTextDeltas(stream);

    expect(reprompt).toContain("Add at most 1 entry");
    expect(getGroupField(manager.getConversation())?.fieldValue).toBeNull();
  });

  it("moves to the next field after a valid group answer", async () => {
    const conversation = createGroupConversation(CONTACTS_CONFIG, {
      formFieldResponses: [
        {
          id: GROUP_FIELD_ID,
          fieldName: "Referral contacts",
          fieldDescription: "Add the people you are referring",
          fieldConfiguration: {
            inputType: "repeatableGroup",
            inputConfiguration: CONTACTS_CONFIG,
          },
          fieldValue: null,
        },
        {
          id: "field_text_2",
          fieldName: "Anything else",
          fieldDescription: "Share any additional notes",
          fieldConfiguration: {
            inputType: "text",
            inputConfiguration: {},
          },
          fieldValue: null,
        },
      ],
      form: createMockForm({
        formFieldsOrders: [GROUP_FIELD_ID, "field_text_2"],
      }),
    });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_group_9");

    const stream = await service.process(
      "Rahul, +91 98765 43210, rahul@example.com",
      GROUP_FIELD_ID,
    );
    const nextQuestion = await consumeTextDeltas(stream);
    const updated = manager.getConversation();

    expect(getGroupField(updated)?.fieldValue).not.toBeNull();
    expect(updated.currentFieldId).toBe("field_text_2");
    expect(updated.finishedAt).toBeNull();
    expect(nextQuestion).toBe(E2E_MOCK_QUESTION);
  });

  it("never runs the answer-sufficiency check for a group", async () => {
    let sufficiencyChecked = false;
    const conversation = createGroupConversation(CONTACTS_CONFIG, {
      form: createMockForm({ answerCheckProvider: "llm" }),
    });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(
      manager,
      "stream_group_sufficiency",
      undefined,
      {
        checkAnswerSufficiency: async () => {
          sufficiencyChecked = true;
          throw new Error("should not run");
        },
      },
    );

    const stream = await service.process(
      "Rahul, +91 98765 43210, rahul@example.com",
      GROUP_FIELD_ID,
    );
    await consumeTextDeltas(stream);

    expect(sufficiencyChecked).toBe(false);
    expect(getGroupField(manager.getConversation())?.fieldValue).not.toBeNull();
  });

  it("summarizes group values as entry counts in prompt context", () => {
    const groupField: FormFieldResponses = {
      id: GROUP_FIELD_ID,
      fieldName: "Referral contacts",
      fieldDescription: "Add the people you are referring",
      fieldConfiguration: {
        inputType: "repeatableGroup",
        inputConfiguration: CONTACTS_CONFIG,
      },
      fieldValue: JSON.stringify([
        {
          Name: "Rahul",
          Phone: "+91 98765 43210",
          Email: "rahul@example.com",
        },
      ]),
    };

    const prompt = buildCollectedFieldsContextPrompt([groupField]);

    expect(prompt).toContain("[1 entries]");
    expect(prompt).not.toContain("rahul@example.com");
  });
});
