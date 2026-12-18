import { auth } from "@convoform/api";
import { isFormOrganizationMember } from "@convoform/api/src/actions/conversation/isFormOrganizationMember";
import { getOneFormWithFields } from "@convoform/api/src/actions/form";
import { db } from "@convoform/db";
import { enforceRateLimit } from "@convoform/rate-limiter";
import type { NextRequest } from "next/server";
import { handlePreviewConversationRequest } from "./handlePreviewConversationRequest";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  return handlePreviewConversationRequest(request, {
    getSession: (headers) => auth.api.getSession({ headers }),
    isFormOrganizationMember: (organizationId, userId) =>
      isFormOrganizationMember(organizationId, userId, { db }),
    getOneFormWithFields: (formId) => getOneFormWithFields(formId, { db }),
    enforceRateLimit: (userId) => enforceRateLimit.AI_EDITOR_PREVIEW(userId),
  });
}
