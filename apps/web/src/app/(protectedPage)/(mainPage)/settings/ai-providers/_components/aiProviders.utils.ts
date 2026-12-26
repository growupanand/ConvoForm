import {
  getByokProvider,
  supportsAiUseCase,
} from "@convoform/ai/src/byok/providers";
import type { AppRouter } from "@convoform/api";
import { PLAN_LIMITS } from "@convoform/common";
import type { AiProviderId, AiUseCase } from "@convoform/db/src/schema";
import type { inferRouterOutputs } from "@trpc/server";

export type AiProviderList =
  inferRouterOutputs<AppRouter>["aiProvider"]["list"];
export type SavedCredential = AiProviderList["credentials"][number];
export type AiSettings = AiProviderList["settings"];

export const USE_CASES: Record<
  AiUseCase,
  { name: string; description: string }
> = {
  chat: {
    name: "Chat",
    description:
      "Asks the questions and reads the answers while someone fills in your form.",
  },
  decisions: {
    name: "Decisions",
    description:
      "Checks if a reply really answers the question, and tags finished responses.",
  },
  background: {
    name: "Background",
    description:
      "Creates forms with AI, translates them and summarizes responses.",
  },
};

export const USE_CASE_IDS = Object.keys(USE_CASES) as AiUseCase[];

export const STATUS_BADGES = {
  active: { label: "Working", variant: "customSuccess" },
  failing: { label: "Not working", variant: "customDanger" },
  untested: { label: "Not tested", variant: "customWarning" },
  disabled: { label: "Off", variant: "secondary" },
} as const satisfies Record<
  SavedCredential["status"],
  { label: string; variant: string }
>;

/** Explains a stored result code. The provider's own words are never stored. */
const FAILURE_REASONS: Record<string, string> = {
  invalid_credentials: "The provider rejected the key.",
  auth_error: "The provider rejected the key.",
  forbidden: "The provider denied access to this key or account.",
  rate_limited:
    "The provider's limit was reached. Check your plan and credit there.",
  not_found: "The provider could not find the model.",
  invalid_request: "The provider did not accept the request for this model.",
  timeout: "The provider took too long to answer.",
  network_error: "The provider could not be reached.",
  decryption_failed: "The saved key could not be read. Replace it.",
  invalid_response: "The model's answer could not be used.",
  empty_response: "The model gave an empty answer.",
  structured_output_unsupported: "The model cannot return structured answers.",
  incomplete_response: "The model stopped before giving a full answer.",
};

export function getFailureReason(code: string | null): string {
  return (code && FAILURE_REASONS[code]) || "The provider returned an error.";
}

/** Why a saved key is not working, from its last call or its last test. */
export function getCredentialProblem(
  credential: SavedCredential,
): string | null {
  if (credential.status !== "failing") {
    return null;
  }

  const { lastTestedAt, lastTestResult, lastFailureAt, lastFailureCode } =
    credential;
  const isCallNewer =
    lastFailureAt !== null &&
    (lastTestedAt === null || lastFailureAt > lastTestedAt);

  return getFailureReason(
    isCallNewer || lastTestResult === "success"
      ? lastFailureCode
      : lastTestResult,
  );
}

export function getUseCasesOf(
  settings: AiSettings,
  credentialId: string,
): AiUseCase[] {
  return USE_CASE_IDS.filter(
    (useCase) => settings[useCase].credentialId === credentialId,
  );
}

/** Keys that can be picked for a use case. A saved choice always stays. */
export function getSelectableCredentials(
  credentials: SavedCredential[],
  useCase: AiUseCase,
  selectedId: string | null,
): SavedCredential[] {
  return credentials.filter(
    ({ id, provider, status }) =>
      id === selectedId ||
      (status === "active" && supportsAiUseCase(provider, useCase)),
  );
}

export function joinNames(names: string[]): string {
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : names[0] ?? "";
}

const FREE_LIMITS = `${PLAN_LIMITS.FREE_RESPONSES} responses in total, a daily limit on new responses, and limits on creating forms with AI`;

export function getRemoveWarning(
  credential: SavedCredential,
  settings: AiSettings,
): string {
  const useCases = getUseCasesOf(settings, credential.id);
  if (useCases.length === 0) {
    return "ConvoForm deletes its copy of this key. Nothing uses it right now.";
  }

  const names = joinNames(useCases.map((useCase) => USE_CASES[useCase].name));
  const limits = useCases.some((useCase) => useCase !== "decisions")
    ? ` The free limits then apply: ${FREE_LIMITS}.`
    : "";

  return `${names} will go back to ConvoForm's default model.${limits}`;
}

/**
 * Where the organization stands with the free limits. The server decides with
 * the same rule: `isOrgUsingByok`.
 */
export function getLimitsNote({
  credentials,
  settings,
}: AiProviderList): string {
  const onDefault = (["chat", "background"] as const).filter((useCase) => {
    const { credentialId } = settings[useCase];
    return !credentials.some(
      ({ id, status }) => id === credentialId && status === "active",
    );
  });

  if (onDefault.length === 0) {
    return "Chat and Background run on your own key, so your organization has no response limits and no limits on creating forms with AI. The storage limits still apply.";
  }

  const names = joinNames(onDefault.map((useCase) => USE_CASES[useCase].name));
  return `The free limits apply to your organization: ${FREE_LIMITS}. To remove them, run Chat and Background on your own key. ${names} still ${onDefault.length > 1 ? "run" : "runs"} on ConvoForm's default model.`;
}

const RECENT_FAILURE_MS = 48 * 60 * 60 * 1_000;

/** Null when no own key failed recently. */
export function getFailureNotice(
  { credentials, settings, recentFallbackCount }: AiProviderList,
  now = Date.now(),
): { title: string; description: string } | null {
  const getNames = (keys: SavedCredential[]) =>
    joinNames(
      USE_CASE_IDS.filter((useCase) =>
        keys.some(({ id }) => id === settings[useCase].credentialId),
      ).map((useCase) => USE_CASES[useCase].name),
    );
  const broken = credentials.filter(
    ({ id, status }) =>
      status === "failing" && getUseCasesOf(settings, id).length > 0,
  );
  const [firstBroken] = broken;

  if (firstBroken && broken.length === 1) {
    return {
      title: `Your ${getByokProvider(firstBroken.provider).name} key is not working`,
      description: `${getCredentialProblem(firstBroken)} ConvoForm's default model is used for ${getNames(broken)} until the key is tested or replaced.`,
    };
  }

  if (firstBroken) {
    const problems = broken.map(
      (key) =>
        `${key.label} (${getNames([key])}): ${getCredentialProblem(key)}`,
    );
    return {
      title: `${broken.length} of your keys are not working`,
      description: `${problems.join(" ")} ConvoForm's default model is used for ${getNames(broken)} until these keys are tested or replaced.`,
    };
  }

  const recent = credentials
    .filter(
      ({ lastFailureAt }) =>
        lastFailureAt !== null &&
        now - lastFailureAt.getTime() < RECENT_FAILURE_MS,
    )
    .sort(
      (a, b) =>
        (b.lastFailureAt?.getTime() ?? 0) - (a.lastFailureAt?.getTime() ?? 0),
    )[0];

  if (!recent || recentFallbackCount === 0) {
    return null;
  }

  return {
    title: `Your ${getByokProvider(recent.provider).name} key failed recently`,
    description: `${getFailureReason(recent.lastFailureCode)} ConvoForm's default model was used ${
      recentFallbackCount === 1 ? "once" : `${recentFallbackCount} times`
    } since the start of yesterday (UTC).`,
  };
}

export type ConnectionValues = {
  provider: AiProviderId;
  label: string;
  secret: string;
  accountId: string;
  baseUrl: string;
  model: string;
};

/** What the last test said about exactly these values. */
export type ConnectionTestState =
  | { status: "untested" }
  | { status: "testing" }
  | { status: "passed" }
  | { status: "failed"; message: string };

/**
 * Finds mistakes that need no request. The server checks everything again.
 * Returns null when the connection can be tested.
 */
export function getConnectionProblem(
  values: ConnectionValues,
  { isReplacing = false }: { isReplacing?: boolean } = {},
): string | null {
  const { requiresAccountId, requiresBaseUrl, defaultTestModel } =
    getByokProvider(values.provider);

  if (values.secret.trim().length < 8) {
    return "Enter the full API key.";
  }

  // The page never gets the saved account ID, so an empty field keeps it.
  const accountId = values.accountId.trim();
  const keepsAccountId = isReplacing && !accountId;
  if (
    requiresAccountId &&
    !keepsAccountId &&
    !/^[a-f0-9]{32}$/i.test(accountId)
  ) {
    return "The account ID must be 32 characters long, with only the letters a to f and digits.";
  }

  if (requiresBaseUrl) {
    const problem = getBaseUrlProblem(values.baseUrl.trim());
    if (problem) {
      return problem;
    }
  }

  return !defaultTestModel && !values.model.trim()
    ? "Enter the name of a model this provider has."
    : null;
}

function getBaseUrlProblem(baseUrl: string): string | null {
  if (!baseUrl) {
    return "Enter the base URL.";
  }

  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return "The base URL is not a full web address. It should look like https://api.example.com/v1.";
  }

  if (url.protocol !== "https:") {
    return "The base URL must start with https://.";
  }

  // `URL` leaves the port empty when it is the standard one.
  return url.port
    ? "The base URL must use the standard port (443). Remove the port number."
    : null;
}

/** Only the fields that the chosen provider needs and that were filled in. */
export function toConnectionInput(values: ConnectionValues) {
  const { requiresAccountId, requiresBaseUrl } = getByokProvider(
    values.provider,
  );
  const accountId = values.accountId.trim();

  return {
    secret: values.secret.trim(),
    ...(requiresAccountId && accountId ? { accountId } : {}),
    ...(requiresBaseUrl ? { baseUrl: values.baseUrl.trim() } : {}),
  };
}
