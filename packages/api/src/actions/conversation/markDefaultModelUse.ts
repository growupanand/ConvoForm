import type { ByokSession } from "@convoform/ai/src/byok/session";
import { and, eq, exists, sql } from "@convoform/db";
import {
  aiProviderCredential,
  conversation,
  organizationAiSettings,
} from "@convoform/db/src/schema";
import { getLogger } from "@convoform/logger";
import type { ActionContext } from "../../types/actionContextType";

/**
 * Notes that ConvoForm's default model answered because the organization's own
 * chat key is failing. A failing key is not loaded for calls at all, so the
 * request's session can't tell. An untested or switched-off key is not broken,
 * so it gets no note. One statement and never fatal.
 */
export async function markDefaultModelUse(
  { id, organizationId }: { id: string; organizationId: string },
  { db }: ActionContext,
  byok: ByokSession | null | undefined,
): Promise<void> {
  // The own key was tried. A fallback during a call is saved with the answers,
  // and only if the daily cap allowed it. Calls without the own key have no cap.
  if (byok?.getTarget("chat")) {
    return;
  }

  try {
    await db
      .update(conversation)
      .set({
        metaData: sql`jsonb_set(coalesce(${conversation.metaData}, '{}'::jsonb), '{usedDefaultModel}', 'true'::jsonb)`,
      })
      .where(
        and(
          eq(conversation.id, id),
          exists(
            db
              .select({ id: aiProviderCredential.id })
              .from(organizationAiSettings)
              .innerJoin(
                aiProviderCredential,
                and(
                  eq(
                    aiProviderCredential.id,
                    organizationAiSettings.chatCredentialId,
                  ),
                  eq(
                    aiProviderCredential.organizationId,
                    organizationAiSettings.organizationId,
                  ),
                ),
              )
              .where(
                and(
                  eq(organizationAiSettings.organizationId, organizationId),
                  eq(aiProviderCredential.status, "failing"),
                ),
              ),
          ),
        ),
      );
  } catch (error) {
    getLogger().error("byok:default_model_note_failed", {
      conversationId: id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
