import { type LLMAnalyticsMetadata, analytics } from "@convoform/analytics";
import type { AiUseCase } from "@convoform/db/src/schema";
import type { LanguageModel } from "ai";
import { getModelConfig, getModelInfo } from "../config";
import { withSafeErrors } from "./errors";
import { createByokLanguageModel } from "./languageModel";
import type { ByokSession, ByokTarget } from "./session";

type LanguageModelInstance = Exclude<LanguageModel, string>;

export type ModelSource = "byok" | "default";

export type ResolvedModel = {
  model: LanguageModelInstance;
  source: ModelSource;
  provider: string;
  modelId: string;
};

/** The model a call really used, in the shape analytics events expect. */
export type ModelInfo = {
  provider: string;
  model: string;
  modelSource: ModelSource;
};

export function toModelInfo(
  resolved: Pick<ResolvedModel, "provider" | "modelId" | "source">,
): ModelInfo {
  return {
    provider: resolved.provider,
    model: resolved.modelId,
    modelSource: resolved.source,
  };
}

/** The key to use, or null for the default. E2E runs always use the mock. */
export function getByokTarget(
  byok: ByokSession | null | undefined,
  useCase: AiUseCase,
): ByokTarget | null {
  if (!byok || process.env.E2E_MOCK_LLM === "1") {
    return null;
  }

  return byok.getTarget(useCase);
}

/** ConvoForm's own model, from the environment. */
export function resolveDefaultModel(
  metadata?: LLMAnalyticsMetadata,
): ResolvedModel {
  const { provider, model } = getModelInfo();
  return {
    model: getModelConfig({ ...metadata, modelSource: "default" }),
    source: "default",
    provider,
    modelId: model,
  };
}

/** The organization's own model. Decrypts the key and never queries the DB. */
export async function resolveByokModel(
  byok: ByokSession,
  target: ByokTarget,
  metadata?: LLMAnalyticsMetadata,
): Promise<ResolvedModel> {
  const { credential, modelId } = target;
  const secret = await byok.decryptSecret(target);
  // Errors are made safe before tracing, which stores the whole error.
  const model = withSafeErrors(
    createByokLanguageModel({
      provider: credential.provider,
      secret,
      model: modelId,
      baseUrl: credential.baseUrl,
    }),
  );

  return {
    model:
      metadata?.userId ?? metadata?.conversationId
        ? (analytics.createTracedModel(model, {
            ...metadata,
            modelSource: "byok",
          }) as LanguageModelInstance)
        : model,
    source: "byok",
    provider: credential.provider,
    modelId,
  };
}
