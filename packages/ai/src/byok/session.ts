import type {
  AiProviderCredential,
  AiUseCase,
  OrganizationAiSettings,
} from "@convoform/db/src/schema";
import { getLogger } from "@convoform/logger";
import { SafeAIError, classifyAIError } from "../utils/classifyAIError";
import { supportsAiUseCase } from "./providers";

/** The columns a call needs. The secret is still encrypted here. */
export type StoredAiCredential = Pick<
  AiProviderCredential,
  | "id"
  | "organizationId"
  | "provider"
  | "baseUrl"
  | "accountId"
  | "encryptedSecret"
  | "iv"
  | "wrappedDataKey"
  | "keyVersion"
  | "consecutiveFailures"
>;

export type StoredAiSettings = Pick<
  OrganizationAiSettings,
  | "chatCredentialId"
  | "chatModel"
  | "decisionsCredentialId"
  | "decisionsModel"
  | "backgroundCredentialId"
  | "backgroundModel"
>;

/** An organization's `active` credentials and its model choices. */
export type OrganizationAi = {
  organizationId: string;
  credentials: StoredAiCredential[];
  settings: StoredAiSettings;
};

export type ByokTarget = {
  useCase: AiUseCase;
  credential: StoredAiCredential;
  modelId: string;
};

/** Database and encryption access, injected so this package needs neither. */
export type ByokHooks = {
  decryptSecret: (credential: StoredAiCredential) => Promise<string>;
  /** Counts one call against the daily cap. False when the cap is used up. */
  reserveFallback: (organizationId: string) => Promise<boolean>;
  recordFailure: (
    credential: StoredAiCredential,
    failure: {
      code: string;
      /** False when the key itself is probably fine. */
      countsTowardLimit: boolean;
    },
  ) => Promise<void>;
  /** Ends a series of failures. */
  resetFailures: (credential: StoredAiCredential) => Promise<void>;
};

/** The saved key could not be decrypted. */
export class ByokSecretError extends SafeAIError {
  /** `isKeyProblem` is false when ConvoForm's own master key is missing. */
  constructor(readonly isKeyProblem: boolean) {
    super("The saved AI key could not be read", "auth_error");
    this.name = "ByokSecretError";
  }
}

/**
 * An organization's own AI keys for the length of one request.
 *
 * Create it per request and never cache it: it remembers which use cases
 * already failed, so one broken key is not tried again for every call.
 */
export class ByokSession {
  private readonly failures = new Map<
    AiUseCase,
    ReturnType<typeof classifyAIError>
  >();
  private readonly credentialsWithFailures: Set<string>;
  private readonly defaultModelUseCases = new Set<AiUseCase>();

  constructor(
    private readonly organizationAi: OrganizationAi,
    private readonly hooks: ByokHooks,
  ) {
    this.credentialsWithFailures = new Set(
      organizationAi.credentials
        .filter(({ consecutiveFailures }) => consecutiveFailures > 0)
        .map(({ id }) => id),
    );
  }

  /** The key and model for a use case, or null to use ConvoForm's default. */
  getTarget(useCase: AiUseCase): ByokTarget | null {
    const { settings, credentials, organizationId } = this.organizationAi;
    const credentialId = settings[`${useCase}CredentialId`];
    const modelId = settings[`${useCase}Model`];
    const credential = credentials.find(
      (item) =>
        item.id === credentialId && item.organizationId === organizationId,
    );

    if (
      !credential ||
      !modelId ||
      !supportsAiUseCase(credential.provider, useCase)
    ) {
      return null;
    }

    return { useCase, credential, modelId };
  }

  /** Set after a failure in this request: go straight to the default. */
  getFailure(useCase: AiUseCase) {
    return this.failures.get(useCase);
  }

  async decryptSecret(target: ByokTarget): Promise<string> {
    try {
      return await this.hooks.decryptSecret(target.credential);
    } catch (error) {
      throw error instanceof ByokSecretError
        ? error
        : new ByokSecretError(true);
    }
  }

  async recordSuccess({ credential }: ByokTarget): Promise<void> {
    if (!this.credentialsWithFailures.delete(credential.id)) {
      return;
    }

    await this.runHook("reset_failures", () =>
      this.hooks.resetFailures(credential),
    );
  }

  async recordFailure(
    { useCase, credential }: ByokTarget,
    error: unknown,
  ): Promise<void> {
    const failure = classifyAIError(error);
    this.failures.set(useCase, failure);
    this.credentialsWithFailures.add(credential.id);

    const { errorType, httpStatus } = failure;
    const isSecretError = error instanceof ByokSecretError;
    const code = isSecretError ? "decryption_failed" : errorType;
    // An answer check has only 1.5 s. A slower model is not a broken key.
    const isSlowDecision = useCase === "decisions" && errorType === "timeout";
    const countsTowardLimit =
      !isSlowDecision && !(isSecretError && !error.isKeyProblem);

    getLogger().warn("byok:call_failed", {
      organizationId: this.organizationAi.organizationId,
      credentialId: credential.id,
      provider: credential.provider,
      useCase,
      errorCode: code,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
    });

    await this.runHook("record_failure", () =>
      this.hooks.recordFailure(credential, { code, countsTowardLimit }),
    );
  }

  /** True when a call that should use the own key ran on the default model. */
  hasUsedDefaultModel(useCase: AiUseCase): boolean {
    return this.defaultModelUseCases.has(useCase);
  }

  /** Fails closed: if the cap can't be checked, ConvoForm's key is not used. */
  async reserveFallback(useCase: AiUseCase): Promise<boolean> {
    const isAllowed =
      (await this.runHook("reserve_fallback", () =>
        this.hooks.reserveFallback(this.organizationAi.organizationId),
      )) ?? false;

    if (isAllowed) {
      this.defaultModelUseCases.add(useCase);
    } else {
      getLogger().warn("byok:fallback_refused", {
        organizationId: this.organizationAi.organizationId,
      });
    }

    return isAllowed;
  }

  /** Bookkeeping must never break the respondent's conversation. */
  private async runHook<T>(
    name: string,
    run: () => Promise<T>,
  ): Promise<T | undefined> {
    try {
      return await run();
    } catch (error) {
      getLogger().error("byok:bookkeeping_failed", {
        organizationId: this.organizationAi.organizationId,
        step: name,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return undefined;
    }
  }
}

/**
 * Returns null when no use case runs on an own key, so those organizations
 * keep exactly the default behaviour.
 */
export function createByokSession(
  organizationAi: OrganizationAi | null | undefined,
  hooks: ByokHooks,
): ByokSession | null {
  if (!organizationAi) {
    return null;
  }

  const session = new ByokSession(organizationAi, hooks);
  const hasTarget = (["chat", "decisions", "background"] as const).some(
    (useCase) => session.getTarget(useCase) !== null,
  );

  return hasTarget ? session : null;
}
