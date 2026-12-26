import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createGuardedFetch } from "@convoform/common";
import type { AiProviderId } from "@convoform/db/src/schema";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  type LanguageModel,
  defaultSettingsMiddleware,
  wrapLanguageModel,
} from "ai";

type LanguageModelInstance = Exclude<LanguageModel, string>;

type ProviderOptions = NonNullable<
  Parameters<LanguageModelInstance["doGenerate"]>[0]["providerOptions"]
>;

/**
 * Models we call with reasoning off, like the built-in default in
 * `llm-providers.ts`. Only list models that accept the "none" effort: others
 * reject the request.
 */
const MODELS_WITHOUT_REASONING: Partial<Record<AiProviderId, string[]>> = {
  openai: ["gpt-6-luna", "gpt-6-sol"],
  openrouter: ["openai/gpt-6-luna"],
};

/** Builds a model that runs on an organization's own key. */
export function createByokLanguageModel({
  provider,
  secret,
  model,
  baseUrl,
  fetchImpl = getByokFetch(provider),
}: {
  provider: AiProviderId;
  secret: string;
  model: string;
  baseUrl?: string | null;
  fetchImpl?: typeof fetch;
}): LanguageModelInstance {
  const providerOptions = getReasoningOptions(provider, model);

  return wrapLanguageModel({
    model: createProviderModel({
      provider,
      secret,
      model,
      baseUrl,
      fetchImpl,
    }),
    middleware: [
      // Some newer models reject a temperature. The connection test sends none,
      // so a key that passed the test must not fail in real calls because of it.
      {
        transformParams: async ({ params }) => ({
          ...params,
          temperature: undefined,
        }),
      },
      ...(providerOptions
        ? [defaultSettingsMiddleware({ settings: { providerOptions } })]
        : []),
    ],
  });
}

export function getByokFetch(provider: AiProviderId): typeof fetch {
  // Custom hosts are user-supplied: re-check DNS and refuse redirects.
  return provider === "custom"
    ? createGuardedFetch({ subject: "AI provider base URL" })
    : fetch;
}

function createProviderModel({
  provider,
  secret,
  model,
  baseUrl,
  fetchImpl,
}: {
  provider: AiProviderId;
  secret: string;
  model: string;
  baseUrl?: string | null;
  fetchImpl: typeof fetch;
}): LanguageModelInstance {
  switch (provider) {
    case "openai":
      return createOpenAI({ apiKey: secret, fetch: fetchImpl }).chat(model);
    case "anthropic":
      return createAnthropic({ apiKey: secret, fetch: fetchImpl })(model);
    case "google":
      return createGoogleGenerativeAI({ apiKey: secret, fetch: fetchImpl })(
        model,
      );
    case "groq":
      return createGroq({ apiKey: secret, fetch: fetchImpl })(model);
    case "openrouter":
      return createOpenRouter({
        apiKey: secret,
        fetch: fetchImpl,
        compatibility: "strict",
      }).chat(model);
    case "custom":
      return createOpenAICompatible({
        name: "custom",
        apiKey: secret,
        baseURL: (baseUrl ?? "").replace(/\/+$/, ""),
        // Without this the schema is dropped from the request.
        supportsStructuredOutputs: true,
        fetch: fetchImpl,
      })(model);
    case "cloudflare":
      throw new Error("Cloudflare credentials only work with the Clef adapter");
  }
}

function getReasoningOptions(
  provider: AiProviderId,
  model: string,
): ProviderOptions | undefined {
  if (!MODELS_WITHOUT_REASONING[provider]?.includes(model)) {
    return undefined;
  }

  // The OpenRouter provider copies its options into the request body as is.
  return provider === "openrouter"
    ? { openrouter: { reasoning_effort: "none" } }
    : { openai: { reasoningEffort: "none" } };
}
