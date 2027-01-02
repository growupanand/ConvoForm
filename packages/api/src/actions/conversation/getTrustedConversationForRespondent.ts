import type { OrganizationAi } from "@convoform/ai/src/byok/session";
import {
  type CoreConversation,
  coreConversationSchema,
} from "@convoform/db/src/schema";
import { PublicError } from "../../lib/publicError";
import type { ActionContext } from "../../types/actionContextType";
import { getFormForConversationWithOrganizationAi } from "../form";
import { getOneConversation } from "./getOneConversation";

export class ConversationAccessError extends PublicError {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ConversationAccessError";
    this.statusCode = statusCode;
  }
}

type TrustedConversationInput = {
  conversationId: string;
  formId: string;
  /** Only used as a fallback when the saved conversation has no field yet. */
  currentFieldId?: string | null;
};

/**
 * Load the conversation and its form from the database for an "existing"
 * conversation request.
 *
 * Everything security-sensitive comes from the database:
 * - `organizationId` and `formId` are never read from the browser payload
 * - `isOwnerPreview` is preserved from the stored conversation metadata, not
 *   recomputed from the current caller or trusted from the body
 * - finished conversations cannot be continued
 */
export async function getTrustedConversationForRespondent(
  input: TrustedConversationInput,
  ctx: ActionContext,
): Promise<{
  conversation: CoreConversation;
  currentFieldId: string;
  /** Kept off the conversation, which is streamed to the browser. */
  organizationAi: OrganizationAi | null;
}> {
  const existingConversation = await getOneConversation(
    input.conversationId,
    ctx,
  );

  if (!existingConversation) {
    throw new ConversationAccessError("Conversation not found", 404);
  }

  if (existingConversation.formId !== input.formId) {
    throw new ConversationAccessError("Conversation not found", 404);
  }

  if (existingConversation.finishedAt) {
    throw new ConversationAccessError("Conversation already completed", 409);
  }

  const loadedForm = await getFormForConversationWithOrganizationAi(
    existingConversation,
    ctx,
  );

  if (!loadedForm) {
    throw new ConversationAccessError("Form not found", 404);
  }

  const isOwnerPreview = existingConversation.metaData?.isOwnerPreview === true;

  const conversation = coreConversationSchema.parse({
    ...existingConversation,
    metaData: {
      ...existingConversation.metaData,
      isOwnerPreview,
    },
    form: loadedForm.form,
  });

  const currentFieldId =
    existingConversation.currentFieldId ?? input.currentFieldId ?? null;

  if (
    !currentFieldId ||
    !conversation.formFieldResponses.some(
      (field) => field.id === currentFieldId,
    )
  ) {
    throw new ConversationAccessError("Conversation is not ready", 409);
  }

  return {
    conversation,
    currentFieldId,
    organizationAi: loadedForm.organizationAi,
  };
}
