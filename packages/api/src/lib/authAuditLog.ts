import type { ActionContext } from "../types/actionContextType";
import { recordAuditLog } from "./auditLog";

/** Better Auth endpoints that change an organization or its people. */
const AUDITED_ENDPOINTS: Record<string, string> = {
  "/organization/create": "organization.create",
  "/organization/update": "organization.update",
  "/organization/delete": "organization.delete",
  "/organization/invite-member": "member.invite",
  "/organization/cancel-invitation": "member.cancelInvitation",
  "/organization/accept-invitation": "member.join",
  "/organization/update-member-role": "member.updateRole",
  "/organization/remove-member": "member.remove",
  "/organization/leave": "member.leave",
};

type AuthEvent = {
  path: string;
  userId: string | null;
  /** The session's organization, for endpoints that don't name one. */
  activeOrganizationId: string | null;
  body: unknown;
  returned: unknown;
};

export function isAuditedAuthEndpoint(path: string): boolean {
  return Object.hasOwn(AUDITED_ENDPOINTS, path);
}

/** Records a successful organization change with the person who made it. */
export async function recordAuthAuditLog(
  event: AuthEvent,
  ctx: Pick<ActionContext, "db">,
): Promise<void> {
  const action = AUDITED_ENDPOINTS[event.path];
  if (!action || event.returned instanceof Error) {
    return;
  }

  const body = toRecord(event.body);
  const returned = toRecord(event.returned);
  const role = Array.isArray(body.role) ? body.role.join(",") : body.role;

  await recordAuditLog(
    {
      action,
      userId: event.userId,
      organizationId:
        toText(body.organizationId) ??
        toText(returned.organizationId) ??
        toText(toRecord(returned.member).organizationId) ??
        (action.startsWith("organization.") ? toText(returned.id) : null) ??
        event.activeOrganizationId,
      // `memberIdOrEmail` can be an address, so the id comes from the result.
      targetId:
        toText(body.memberId) ??
        toText(body.invitationId) ??
        toText(toRecord(returned.member).id) ??
        toText(returned.id),
      details: typeof role === "string" ? { role } : null,
    },
    ctx,
  );
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function toText(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}
