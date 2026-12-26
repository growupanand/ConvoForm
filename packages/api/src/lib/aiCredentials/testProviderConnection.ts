import {
  type AiProviderConnectionTestInput,
  type AiProviderConnectionTestResult,
  getByokProvider,
  testAiProviderConnection as testProviderConnection,
} from "@convoform/ai";

export type {
  AiProviderConnectionTestInput,
  AiProviderConnectionTestResult,
  AiProviderTestErrorCode,
} from "@convoform/ai";

/**
 * Local wrapper so router tests can replace the real provider call without
 * mocking the whole `@convoform/ai` package (Bun mocks are process-wide).
 */
export function testAiProviderConnection(
  input: AiProviderConnectionTestInput,
): Promise<AiProviderConnectionTestResult> {
  return process.env.E2E_MOCK_LLM === "1"
    ? mockProviderConnection(input)
    : testProviderConnection(input);
}

/** E2E runs never call a real provider. A key with "invalid" is rejected. */
async function mockProviderConnection({
  provider,
  model,
  secret,
}: AiProviderConnectionTestInput): Promise<AiProviderConnectionTestResult> {
  return secret.includes("invalid")
    ? {
        ok: false,
        provider,
        errorCode: "invalid_credentials",
        message: "The provider rejected this API key.",
      }
    : {
        ok: true,
        provider,
        model:
          model ?? getByokProvider(provider).defaultTestModel ?? "e2e-mock",
      };
}
