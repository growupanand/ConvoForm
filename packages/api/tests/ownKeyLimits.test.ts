import { beforeEach, describe, expect, it, mock } from "bun:test";
import * as realAi from "@convoform/ai";
import type { generateFormFields } from "@convoform/ai";
import * as realRateLimiter from "@convoform/rate-limiter";

let limiterCalls: string[] = [];
let requestedFields: (number | undefined)[] = [];

// Bun keeps module mocks across files, so keep everything else real.
mock.module("@convoform/rate-limiter", () => ({
  ...realRateLimiter,
  // Not built from the real one: another test file may have replaced it.
  enforceRateLimit: new Proxy(
    {},
    {
      get: (_target, name) => async () => {
        limiterCalls.push(String(name));
      },
    },
  ),
}));
mock.module("@convoform/ai", () => ({
  ...realAi,
  generateFormFields: async ({
    maxFields,
  }: Parameters<typeof generateFormFields>[0]) => {
    requestedFields.push(maxFields);
    return {
      object: {
        formName: "Trip",
        formDescription: "Plan a trip",
        fields: [
          {
            fieldName: "Name",
            fieldDescription: "Your name",
            fieldConfiguration: { inputType: "text", inputConfiguration: {} },
          },
        ],
        reasoning: "Short",
        confidence: 1,
        estimatedCompletionTime: 1,
      },
    };
  },
}));

const { aiFormGenerationRouter } = await import(
  "../src/router/aiFormGeneration"
);
const { usageRouter } = await import("../src/router/usage");

const formContext =
  "A form that collects travel plans from a group of friends.";
const ownKeySettings = {
  chatCredentialId: "key_1",
  chatModel: "gpt-6-luna",
  backgroundCredentialId: "key_1",
  backgroundModel: "gpt-6-luna",
};

function createContext({ settings }: { settings?: Record<string, unknown> }) {
  const db = {
    query: {
      aiProviderCredential: {
        findMany: async () => [
          {
            id: "key_1",
            organizationId: "org_1",
            provider: "openai",
            consecutiveFailures: 0,
          },
        ],
      },
      organizationAiSettings: { findFirst: async () => settings },
    },
    select: (columns: Record<string, unknown>) => ({
      from: () => ({
        where: async () =>
          "startedCount" in columns ? [{ startedCount: 7 }] : [{ value: 620 }],
      }),
    }),
    insert: () => {
      throw new Error("stop after the limits");
    },
  };
  return {
    db,
    auth: { userId: "user_1", orgId: "org_1", orgRole: "owner" },
    user: {},
    headers: new Headers(),
  } as never;
}

const freeContext = createContext({
  settings: { ...ownKeySettings, backgroundCredentialId: null },
});
const ownKeyContext = createContext({ settings: ownKeySettings });

beforeEach(() => {
  limiterCalls = [];
  requestedFields = [];
});

describe("AI form generation limits", () => {
  it("caps the fields only without an own key for Chat and Background", async () => {
    const free = aiFormGenerationRouter.createCaller(freeContext);
    const ownKey = aiFormGenerationRouter.createCaller(ownKeyContext);

    await free.generateFieldsProtected({ formContext });
    await free.generateFieldsProtected({ formContext, maxFields: 15 });
    expect(limiterCalls).toEqual([
      "AI_PROTECTED_SESSION",
      "AI_PROTECTED_SESSION",
    ]);
    await ownKey.generateFieldsProtected({ formContext });
    await ownKey.generateFieldsProtected({ formContext, maxFields: 12 });

    expect(requestedFields).toEqual([8, 8, 15, 12]);
    expect(limiterCalls).toHaveLength(2);
  });

  it("limits creating forms only without an own key", async () => {
    const input = {
      formName: "Trip",
      formDescription: "Plan a trip",
      welcomeScreenTitle: "Your trip",
      welcomeScreenMessage: "Tell us about it",
      endingMessage: "",
      selectedFields: [
        {
          fieldName: "City",
          fieldDescription: "Where to go",
          fieldConfiguration: {
            inputType: "text" as const,
            inputConfiguration: {},
          },
        },
      ],
    };

    for (const context of [freeContext, ownKeyContext]) {
      await expect(
        aiFormGenerationRouter
          .createCaller(context)
          .createFormFromFields(input),
      ).rejects.toThrow("stop after the limits");
    }
    expect(limiterCalls).toEqual(["CORE_CREATE"]);
  });

  it("gives the public generator its own limit, and never the own-key one", async () => {
    await aiFormGenerationRouter
      .createCaller(ownKeyContext)
      .generateFields({ formContext, maxFields: 15 });

    expect(limiterCalls).toEqual(["AI_PUBLIC_FORM_GENERATION"]);
    expect(requestedFields).toEqual([8]);
  });

  it("reports no limit for an own key", async () => {
    const free = await aiFormGenerationRouter
      .createCaller(freeContext)
      .getUsageLimits();
    const ownKey = await aiFormGenerationRouter
      .createCaller(ownKeyContext)
      .getUsageLimits();

    expect(free.fieldsPerGeneration.limit).toBe(8);
    expect(ownKey.fieldsPerGeneration.limit).toBe(-1);
    expect(ownKey.generationsPerMonth.limit).toBe(-1);
  });
});

describe("usage card data", () => {
  it("lifts only the response limits for an own key", async () => {
    const free = await usageRouter.createCaller(freeContext).getUsgae();
    const ownKey = await usageRouter.createCaller(ownKeyContext).getUsgae();
    const getLimits = (rows: typeof free) =>
      Object.fromEntries(rows.map(({ label, limit }) => [label, limit]));

    expect(getLimits(free)).toMatchObject({
      Responses: 500,
      "Responses today": 20,
    });
    expect(free.find(({ label }) => label === "Responses today")?.value).toBe(
      7,
    );

    const limits = getLimits(ownKey);
    expect(limits.Responses).toBeNull();
    expect(limits).not.toHaveProperty("Responses today");
    for (const label of ["File Storage", "Video Storage", "Photo Storage"]) {
      expect(limits[label]).toBe(getLimits(free)[label] as number);
      expect(limits[label]).toBeGreaterThan(0);
    }
  });
});
