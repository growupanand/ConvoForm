import type { AiProviderId } from "@convoform/db/src/schema";
import {
  APICallError,
  NoObjectGeneratedError,
  generateObject,
  generateText,
} from "ai";
import { extractFieldAnswerOutputSchema } from "../ai-actions/extractFieldAnswer";
import {
  InvalidCloudflareModelError,
  buildCloudflareClefRequest,
  buildCloudflareRunUrl,
} from "../decision/cloudflareClef";
import { createByokLanguageModel, getByokFetch } from "./languageModel";
import { getByokProvider } from "./providers";

export const DEFAULT_PROVIDER_TEST_TIMEOUT_MS = 15_000;

/**
 * Same limit as answer extraction. Reasoning models spend part of it before
 * they write any visible output.
 */
const TEST_MAX_OUTPUT_TOKENS = 1_000;

export const AI_PROVIDER_TEST_ERROR_CODES = [
  "invalid_credentials",
  "forbidden",
  "rate_limited",
  "not_found",
  "timeout",
  "network_error",
  "provider_error",
  "invalid_configuration",
  "structured_output_unsupported",
  "incomplete_response",
] as const;

export type AiProviderTestErrorCode =
  (typeof AI_PROVIDER_TEST_ERROR_CODES)[number];

export type AiProviderConnectionTestInput = {
  provider: AiProviderId;
  secret: string;
  model?: string;
  accountId?: string;
  baseUrl?: string;
  timeoutMs?: number;
  /** Injectable for tests. */
  fetch?: typeof fetch;
};

export type AiProviderConnectionTestResult =
  | {
      ok: true;
      provider: AiProviderId;
      model: string;
    }
  | {
      ok: false;
      provider: AiProviderId;
      errorCode: AiProviderTestErrorCode;
      /** Safe, UI-ready explanation. Never contains the secret. */
      message: string;
    };

const ERROR_MESSAGES: Record<AiProviderTestErrorCode, string> = {
  invalid_credentials: "The provider rejected this API key.",
  forbidden: "The provider denied access to this key or account.",
  rate_limited: "The provider is rate limiting this key. Try again later.",
  not_found: "The provider could not find the requested model.",
  timeout: "The provider did not respond in time.",
  network_error: "Could not reach the provider.",
  provider_error: "The provider returned an error.",
  invalid_configuration:
    "This provider connection is not configured correctly.",
  structured_output_unsupported:
    "This model cannot return structured answers, which ConvoForm needs. Choose another model.",
  incomplete_response:
    "The model stopped before giving a full answer. It may have refused the test, or used its output limit on reasoning. Try again or choose another model.",
};

const MISSING_MODEL_MESSAGE =
  "Enter a model name to test this provider. It has no default model.";

class StructuredOutputUnsupportedError extends Error {
  constructor() {
    super("Model does not support structured output");
    this.name = "StructuredOutputUnsupportedError";
  }
}

class IncompleteResponseError extends Error {
  constructor() {
    super("Model stopped before giving a full answer");
    this.name = "IncompleteResponseError";
  }
}

class ProviderTestTimeoutError extends Error {
  constructor() {
    super("Provider connection test timed out");
    this.name = "ProviderTestTimeoutError";
  }
}

/**
 * Makes a small real call with the supplied credentials, using the same
 * structured output that answer extraction depends on.
 *
 * The result is intentionally coarse: callers store the error code, never the
 * provider's raw error, because provider messages can echo request details.
 */
export async function testAiProviderConnection(
  input: AiProviderConnectionTestInput,
): Promise<AiProviderConnectionTestResult> {
  const definition = getByokProvider(input.provider);
  const model = input.model?.trim() || definition.defaultTestModel;
  const timeoutMs = input.timeoutMs ?? DEFAULT_PROVIDER_TEST_TIMEOUT_MS;
  const secret = input.secret.trim();

  if (!secret) {
    return failure(input.provider, "invalid_configuration");
  }

  if (definition.requiresAccountId && !input.accountId?.trim()) {
    return failure(input.provider, "invalid_configuration");
  }

  if (definition.requiresBaseUrl && !input.baseUrl?.trim()) {
    return failure(input.provider, "invalid_configuration");
  }

  if (!model) {
    return failure(
      input.provider,
      "invalid_configuration",
      MISSING_MODEL_MESSAGE,
    );
  }

  try {
    const fetchImpl = input.fetch ?? getByokFetch(input.provider);

    await withTimeout(
      (signal) =>
        definition.testMode === "cloudflare-clef"
          ? runCloudflareClefTest({
              secret,
              accountId: input.accountId ?? "",
              model,
              fetchImpl,
              signal,
            })
          : runLanguageModelTest({
              provider: input.provider,
              secret,
              model,
              baseUrl: input.baseUrl,
              fetchImpl,
              signal,
            }),
      timeoutMs,
    );

    return { ok: true, provider: input.provider, model };
  } catch (error) {
    return failure(input.provider, mapTestError(error));
  }
}

function failure(
  provider: AiProviderId,
  errorCode: AiProviderTestErrorCode,
  message = ERROR_MESSAGES[errorCode],
): AiProviderConnectionTestResult {
  return {
    ok: false,
    provider,
    errorCode,
    message,
  };
}

async function runLanguageModelTest({
  provider,
  secret,
  model,
  baseUrl,
  fetchImpl,
  signal,
}: {
  provider: AiProviderId;
  secret: string;
  model: string;
  baseUrl?: string;
  fetchImpl: typeof fetch;
  signal: AbortSignal;
}) {
  const languageModel = createByokLanguageModel({
    provider,
    secret,
    model,
    baseUrl,
    fetchImpl,
  });

  const callSettings = {
    model: languageModel,
    maxOutputTokens: TEST_MAX_OUTPUT_TOKENS,
    maxRetries: 0,
    abortSignal: signal,
  };

  try {
    await generateObject({
      ...callSettings,
      schema: extractFieldAnswerOutputSchema,
      prompt:
        'The form asked "What is your name?" and the user replied "Ada Lovelace". Extract the answer.',
    });
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      // A cut-off, refused or empty answer says nothing about whether the model
      // supports structured output. We don't retry with a larger limit, because
      // real answer extraction has the same limit and would fail too.
      throw error.finishReason === "length" ||
        error.finishReason === "content-filter" ||
        !error.text?.trim()
        ? new IncompleteResponseError()
        : new StructuredOutputUnsupportedError();
    }

    if (!isStructuredOutputRejection(error)) {
      throw error;
    }

    // If a plain text call works, the key and model are fine and only
    // structured output is missing.
    await generateText({
      ...callSettings,
      prompt: "Reply with the single word OK.",
    });
    throw new StructuredOutputUnsupportedError();
  }
}

/**
 * True when the provider rejected the request because it does not support the
 * parameter that carries our schema. The SDK sends it as a response format or
 * as a tool, depending on the provider. The error text is only matched here,
 * never stored or returned.
 */
function isStructuredOutputRejection(error: unknown): boolean {
  if (
    !APICallError.isInstance(error) ||
    (error.statusCode !== 400 && error.statusCode !== 422)
  ) {
    return false;
  }

  const details = `${error.message} ${error.responseBody ?? ""}`;
  return (
    /response[_ ]?(format|schema|mime_?type)|json[_ ](schema|object|mode)|structured[_ ]outputs?|\btools?\b|tool_choice|function calling/i.test(
      details,
    ) &&
    /unsupported|(not|n't) (support(ed)?|enabled|available|allowed|permitted)|unknown|unrecognized/i.test(
      details,
    )
  );
}

async function runCloudflareClefTest({
  secret,
  accountId,
  model,
  fetchImpl,
  signal,
}: {
  secret: string;
  accountId: string;
  model: string;
  fetchImpl: typeof fetch;
  signal: AbortSignal;
}) {
  const response = await fetchImpl(buildCloudflareRunUrl(accountId, model), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      buildCloudflareClefRequest(
        {
          fieldQuestion: "What is your name?",
          fieldType: "text",
          answer: "Ada Lovelace",
          recentTurns: [],
        },
        model,
      ),
    ),
    signal,
    redirect: "manual",
  });

  if (!response.ok) {
    throw new ProviderHttpError(response.status);
  }
}

class ProviderHttpError extends Error {
  constructor(readonly statusCode: number) {
    super("Provider request failed");
    this.name = "ProviderHttpError";
  }
}

function mapTestError(error: unknown): AiProviderTestErrorCode {
  if (error instanceof InvalidCloudflareModelError) {
    return "invalid_configuration";
  }

  if (error instanceof StructuredOutputUnsupportedError) {
    return "structured_output_unsupported";
  }

  if (error instanceof IncompleteResponseError) {
    return "incomplete_response";
  }

  if (error instanceof ProviderTestTimeoutError) {
    return "timeout";
  }

  const name = error instanceof Error ? error.name : "";
  if (name === "AbortError" || name === "TimeoutError") {
    return "timeout";
  }

  const statusCode = getStatusCode(error);
  if (statusCode !== undefined) {
    if (statusCode === 401) return "invalid_credentials";
    if (statusCode === 403) return "forbidden";
    if (statusCode === 404) return "not_found";
    if (statusCode === 408) return "timeout";
    if (statusCode === 429) return "rate_limited";
    if (statusCode >= 500) return "provider_error";
    if (statusCode >= 400 && statusCode < 500) return "provider_error";
  }

  // Network failures surface as TypeError("fetch failed") from undici.
  if (error instanceof TypeError) {
    return "network_error";
  }

  return "provider_error";
}

function getStatusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const statusCode = (error as { statusCode?: unknown }).statusCode;
  if (typeof statusCode === "number") {
    return statusCode;
  }

  const response = (error as { response?: unknown }).response;
  if (typeof response === "object" && response !== null) {
    const responseStatus = (response as { status?: unknown }).status;
    if (typeof responseStatus === "number") {
      return responseStatus;
    }
  }

  return undefined;
}

async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ProviderTestTimeoutError());
    }, timeoutMs);
  });

  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
