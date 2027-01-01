import { and, eq, gte } from "@convoform/db";
import {
  conversation,
  form,
  formVersion,
  notOwnerPreview,
} from "@convoform/db/src/schema";

import {
  DASHBOARD_RANGES,
  type Dashboard,
  type DashboardForm,
  type DashboardRange,
  type DashboardSetup,
  buildDashboard,
} from "../../lib/dashboard";
import type { ActionContext } from "../../types/actionContextType";

type OrgActionContext = ActionContext & { orgId: string };

const DAY_MS = 24 * 60 * 60 * 1000;

export async function getDashboard(
  { range, timeZone }: { range: DashboardRange; timeZone: string },
  ctx: OrgActionContext,
): Promise<Dashboard> {
  const [conversations, forms, setup] = await Promise.all([
    getConversations(range, ctx),
    getForms(ctx),
    getSetup(ctx),
  ]);

  return buildDashboard({
    conversations,
    forms,
    setup,
    range,
    timeZone,
  });
}

/** Reads no answers, names or transcripts, so large organizations stay cheap. */
function getConversations(range: DashboardRange, ctx: OrgActionContext) {
  // This period and the one before it, and always enough to pick the forms of
  // the chart. The extra days cover time zones.
  const days = Math.max(range * 2, ...DASHBOARD_RANGES) + 2;
  const since = new Date(Date.now() - days * DAY_MS);

  return ctx.db
    .select({
      formId: conversation.formId,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      finishedAt: conversation.finishedAt,
      isInProgress: conversation.isInProgress,
      channelType: conversation.channelType,
    })
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, ctx.orgId),
        gte(conversation.createdAt, since),
        notOwnerPreview(conversation),
      ),
    );
}

function getForms(ctx: OrgActionContext): Promise<DashboardForm[]> {
  return ctx.db
    .select({ id: form.id, name: form.name, createdAt: form.createdAt })
    .from(form)
    .where(eq(form.organizationId, ctx.orgId));
}

async function getSetup(ctx: OrgActionContext): Promise<DashboardSetup> {
  const [anyVersion, lastResponse] = await Promise.all([
    ctx.db
      .select({ id: formVersion.id })
      .from(formVersion)
      .innerJoin(form, eq(formVersion.formId, form.id))
      .where(eq(form.organizationId, ctx.orgId))
      .limit(1),
    ctx.db.query.conversation.findFirst({
      columns: { createdAt: true },
      where: (conversation, { and, eq }) =>
        and(
          eq(conversation.organizationId, ctx.orgId),
          notOwnerPreview(conversation),
        ),
      orderBy: (conversation, { desc }) => [desc(conversation.createdAt)],
    }),
  ]);

  return {
    hasPublishedForm: anyVersion.length > 0,
    lastResponseAt: lastResponse?.createdAt ?? null,
  };
}
