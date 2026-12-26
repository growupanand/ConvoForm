import type { LLMAnalyticsMetadata } from "@convoform/analytics";
import type { AiUseCase } from "@convoform/db/src/schema";
import type { LanguageModel } from "ai";
import { withTimeout } from "../decision/timeout";
import {
  type AIErrorType,
  SafeAIError,
  classifyAIError,
} from "../utils/classifyAIError";
import { BYOK_FALLBACK_TIMEOUT_MS, getByokConfig } from "./config";
import {
  ByokFallbackUnavailableError,
  ByokTimeoutError,
  toSafeProviderError,
} from "./errors";
import {
  type ModelInfo,
  type ResolvedModel,
  getByokTarget,
  resolveByokModel,
  resolveDefaultModel,
  toModelInfo,
} from "./resolveModel";
import type { ByokSession, ByokTarget } from "./session";

type LanguageModelInstance = Exclude<LanguageModel, string>;
type StreamOptions = Parameters<LanguageModelInstance["doStream"]>[0];
type StreamResult = Awaited<ReturnType<LanguageModelInstance["doStream"]>>;
type StreamPart = StreamResult["stream"] extends ReadableStream<infer T>
  ? T
  : never;

export type ByokFailure = ModelInfo & {
  errorType: AIErrorType;
  httpStatus?: number;
  latencyMs: number;
};

/** Options every AI action accepts to run on the organization's own key. */
export type AiCallOptions = {
  /** The organization's own keys. Leave out to use ConvoForm's default. */
  byok?: ByokSession | null;
  /** Called with the model of each attempt, so callers report the real one. */
  onModelAttempt?: (model: ModelInfo) => void;
  /** The own key failed. The call may still succeed on the default model. */
  onByokFailure?: (failure: ByokFailure) => void;
};

type FallbackOptions = AiCallOptions & {
  metadata?: LLMAnalyticsMetadata;
};

/** Settings that only calls for a BYOK organization override. */
export type CallLimits = {
  maxRetries?: number;
  abortSignal?: AbortSignal;
};

/**
 * Runs one AI call on the organization's own key. If that fails, runs it once
 * more on ConvoForm's default model, as long as the daily cap allows it.
 *
 * Organizations without an own key get the default model and no extra limits.
 */
export async function runWithFallback<T>(
  {
    useCase,
    ...options
  }: FallbackOptions & { useCase: Exclude<AiUseCase, "decisions"> },
  run: (resolved: ResolvedModel, limits: CallLimits) => Promise<T>,
): Promise<T> {
  const { byok, metadata, onModelAttempt } = options;
  const target = getByokTarget(byok, useCase);

  if (!byok || !target) {
    const resolved = resolveDefaultModel(metadata);
    onModelAttempt?.(toModelInfo(resolved));
    return run(resolved, {});
  }

  const config = getByokConfig();
  const attempt = await tryByok(options, byok, target, (resolved) =>
    withTimeout(
      (abortSignal) =>
        run(resolved, {
          // Chat has no time for a second try.
          maxRetries: useCase === "chat" ? 0 : 1,
          abortSignal,
        }),
      useCase === "chat" ? config.chatTimeoutMs : config.backgroundTimeoutMs,
      () => new ByokTimeoutError(),
    ),
  );

  if (attempt.isSuccess) {
    return attempt.value;
  }

  onModelAttempt?.(toModelInfo(attempt.model));
  return withTimeout(
    (abortSignal) => run(attempt.model, { maxRetries: 0, abortSignal }),
    BYOK_FALLBACK_TIMEOUT_MS[useCase],
    () => new DOMException("The default AI model timed out", "TimeoutError"),
  );
}

/**
 * The model for a streamed question. Like `runWithFallback`, but it can only
 * switch to the default until the first word: a started stream never restarts.
 */
export function createStreamModel(options: FallbackOptions): {
  model: LanguageModelInstance;
  maxRetries?: number;
} {
  const { byok, metadata, onModelAttempt } = options;
  const target = getByokTarget(byok, "chat");

  if (!byok || !target) {
    const resolved = resolveDefaultModel(metadata);
    onModelAttempt?.(toModelInfo(resolved));
    return { model: resolved.model };
  }

  return {
    // The fallback is the retry.
    maxRetries: 0,
    model: {
      specificationVersion: "v2",
      provider: target.credential.provider,
      modelId: target.modelId,
      supportedUrls: {},
      doGenerate: () => {
        throw new Error("This model only supports streaming");
      },
      doStream: async (streamOptions) => {
        const attempt = await tryByok(options, byok, target, ({ model }) =>
          startStream(model, streamOptions, getByokConfig().chatTimeoutMs),
        );

        if (attempt.isSuccess) {
          return attempt.value;
        }

        onModelAttempt?.(toModelInfo(attempt.model));
        return attempt.model.model.doStream(streamOptions);
      },
    },
  };
}

type ByokAttempt<T> =
  | { isSuccess: true; value: T }
  /** The own key failed. `model` is the default, already counted. */
  | { isSuccess: false; model: ResolvedModel };

async function tryByok<T>(
  { metadata, onModelAttempt, onByokFailure }: FallbackOptions,
  byok: ByokSession,
  target: ByokTarget,
  run: (resolved: ResolvedModel) => Promise<T>,
): Promise<ByokAttempt<T>> {
  let failure = byok.getFailure(target.useCase);

  if (!failure) {
    const startedAt = Date.now();
    const modelInfo: ModelInfo = {
      provider: target.credential.provider,
      model: target.modelId,
      modelSource: "byok",
    };
    onModelAttempt?.(modelInfo);

    try {
      const value = await run(await resolveByokModel(byok, target, metadata));
      await byok.recordSuccess(target);
      return { isSuccess: true, value };
    } catch (error) {
      failure = classifyAIError(error);
      onByokFailure?.({
        ...modelInfo,
        ...failure,
        latencyMs: Date.now() - startedAt,
      });
      await byok.recordFailure(target, error);
    }
  }

  if (!(await byok.reserveFallback(target.useCase))) {
    throw new ByokFallbackUnavailableError(
      failure.errorType,
      failure.httpStatus,
    );
  }

  return { isSuccess: false, model: resolveDefaultModel(metadata) };
}

/**
 * Starts a stream and waits for its first text, so an error, a timeout or an
 * empty answer is known while switching to the default is still possible.
 */
async function startStream(
  model: LanguageModelInstance,
  options: StreamOptions,
  timeoutMs: number,
): Promise<StreamResult> {
  const { stream, bufferedParts, reader } = await withTimeout(
    async (timeoutSignal) => {
      const result = await model.doStream({
        ...options,
        abortSignal: options.abortSignal
          ? AbortSignal.any([options.abortSignal, timeoutSignal])
          : timeoutSignal,
      });
      const reader = result.stream.getReader();
      timeoutSignal.addEventListener("abort", () => {
        reader.cancel().catch(() => undefined);
      });

      return {
        stream: result,
        reader,
        bufferedParts: await readUntilText(reader),
      };
    },
    timeoutMs,
    () => new ByokTimeoutError(),
  );

  return {
    ...stream,
    stream: new ReadableStream<StreamPart>({
      start(controller) {
        for (const part of bufferedParts) {
          controller.enqueue(part);
        }
      },
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
          } else {
            controller.enqueue(value);
          }
        } catch (error) {
          controller.error(toSafeProviderError(error));
        }
      },
      cancel: (reason) => reader.cancel(reason),
    }),
  };
}

async function readUntilText(
  reader: ReadableStreamDefaultReader<StreamPart>,
): Promise<StreamPart[]> {
  const parts: StreamPart[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      throw new SafeAIError(
        "The AI provider returned no text",
        "empty_response",
      );
    }
    if (value.type === "error") {
      throw toSafeProviderError(value.error);
    }

    parts.push(value);
    if (value.type === "text-delta" && value.delta.trim()) {
      return parts;
    }
  }
}
