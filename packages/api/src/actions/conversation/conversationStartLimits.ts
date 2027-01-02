import { getDailyConversationLimit } from "@convoform/ai/src/byok/config";
import type { ByokSession } from "@convoform/ai/src/byok/session";
import {
  DAILY_RESPONSE_LIMIT_MESSAGE,
  DEMO_FORM_ID,
  FEATURE_NAMES,
  PLAN_IDS,
  getPlanLimit,
  isOverLimit,
} from "@convoform/common";
import { and, eq, lt, sql } from "@convoform/db";
import { aiConversationUsage } from "@convoform/db/src/schema";
import { getLogger } from "@convoform/logger";
import { isOrgUsingByok } from "../../lib/aiCredentials/organizationAi";
import { PublicError } from "../../lib/publicError";
import type { ActionContext } from "../../types/actionContextType";
import { getOrganizationFormsCountByFormId } from "./getOrganizationFormsCountByFormId";

/** The organization used up its responses for today on ConvoForm's AI. */
export class DailyResponseLimitError extends PublicError {
  constructor() {
    super(DAILY_RESPONSE_LIMIT_MESSAGE, { cause: { statusCode: 429 } });
    this.name = "DailyResponseLimitError";
  }
}

/**
 * Checks the free limits before a respondent starts a form, on the web and on
 * channels. An organization that runs on its own AI key has neither limit.
 *
 * Call it only for a new conversation: a respondent who already started can
 * always finish.
 *
 * @throws when the total or the daily limit is reached.
 */
export async function assertCanStartConversation(
  {
    form,
    byok,
  }: {
    form: { id: string; organizationId: string };
    byok: ByokSession | null;
  },
  ctx: ActionContext,
): Promise<void> {
  if (
    form.id === DEMO_FORM_ID ||
    process.env.NODE_ENV === "development" ||
    isOrgUsingByok(byok)
  ) {
    return;
  }

  const responseCount = await getOrganizationFormsCountByFormId(form.id, ctx);

  if (responseCount === undefined) {
    getLogger().error("limits:response_count_missing", { formId: form.id });
  } else if (
    isOverLimit(
      responseCount,
      PLAN_IDS.FREE, // TODO: Replace with actual user's plan ID
      FEATURE_NAMES.FORM_RESPONSES,
    )
  ) {
    const limit = getPlanLimit(PLAN_IDS.FREE, FEATURE_NAMES.FORM_RESPONSES);
    throw new PublicError(
      `Form submissions limit exceeded. Maximum ${limit} responses allowed.`,
      { cause: { statusCode: 403 } },
    );
  }

  if (!(await reserveDailyResponse(form.organizationId, ctx))) {
    getLogger().warn("limits:daily_responses_reached", {
      organizationId: form.organizationId,
    });
    throw new DailyResponseLimitError();
  }
}

/** Counts one response for today. False when the allowance is used up. */
async function reserveDailyResponse(
  organizationId: string,
  { db }: ActionContext,
): Promise<boolean> {
  const limit = getDailyConversationLimit();
  if (limit === -1) {
    return true;
  }
  if (limit === 0) {
    return false;
  }

  try {
    // One statement, so parallel starts can't pass the limit together.
    const [reserved] = await db
      .insert(aiConversationUsage)
      .values({ organizationId, day: getUtcDay(), startedCount: 1 })
      .onConflictDoUpdate({
        target: [aiConversationUsage.organizationId, aiConversationUsage.day],
        set: {
          startedCount: sql`${aiConversationUsage.startedCount} + 1`,
          updatedAt: new Date(),
        },
        setWhere: lt(aiConversationUsage.startedCount, limit),
      })
      .returning({ id: aiConversationUsage.id });

    return reserved !== undefined;
  } catch (error) {
    // A broken counter must not close every form.
    getLogger().error("limits:daily_responses_check_failed", {
      organizationId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return true;
  }
}

/** How many responses the organization started today (UTC). */
export async function getDailyResponseCount(
  organizationId: string,
  { db }: ActionContext,
): Promise<number> {
  const [usage] = await db
    .select({ startedCount: aiConversationUsage.startedCount })
    .from(aiConversationUsage)
    .where(
      and(
        eq(aiConversationUsage.organizationId, organizationId),
        eq(aiConversationUsage.day, getUtcDay()),
      ),
    );

  return usage?.startedCount ?? 0;
}

function getUtcDay(): string {
  return new Date().toISOString().slice(0, 10);
}
