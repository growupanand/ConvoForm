export const PROVIDER_CONFIG = {
  openai: {
    id: "openai",
    name: "OpenAI",
    // gpt-4o-mini shuts down on 2027-01-14. It stays valid until then so
    // deployments that still set it keep working.
    models: ["gpt-6-luna", "gpt-4o-mini"] as const,
    defaultModel: "gpt-6-luna",
  },
  groq: {
    id: "groq",
    name: "Groq",
    models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"] as const,
    defaultModel: "openai/gpt-oss-120b",
  },
  ollama: {
    id: "ollama", // Added ID consistency
    name: "Ollama",
    models: ["smollm", "qwen2.5"] as const,
    defaultModel: "qwen2.5:1.5b",
  },
} as const;

export type LLMProviderName = keyof typeof PROVIDER_CONFIG;

export function getSupportedProviders(): LLMProviderName[] {
  return Object.keys(PROVIDER_CONFIG) as LLMProviderName[];
}

export function isValidProvider(provider: string): provider is LLMProviderName {
  return provider in PROVIDER_CONFIG;
}

export function isValidModel(
  provider: LLMProviderName,
  model: string,
): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const config = PROVIDER_CONFIG[provider] as any;
  if (!config) return false;

  // Allow exact match or prefix match (soft validation)
  return config.models.some((m: string) => m === model || model.startsWith(m));
}

export function getDefaultConfig(): {
  provider: LLMProviderName;
  model: string;
} {
  return {
    provider: "openai",
    model: PROVIDER_CONFIG.openai.defaultModel,
  };
}
