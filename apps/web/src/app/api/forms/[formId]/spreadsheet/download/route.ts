import { auth } from "@convoform/api";
import { getOrganizationRole } from "@convoform/api/src/actions/organization/getOrganizationRole";
import { buildFilledExcelDownload } from "@convoform/api/src/actions/spreadsheet/downloadFilledExcel";
import { recordAuditLog } from "@convoform/api/src/lib/auditLog";
import { roleHasPermission } from "@convoform/api/src/lib/permissions";
import { db } from "@convoform/db";
import { TRPCError } from "@trpc/server";
import type { NextRequest } from "next/server";
import { z } from "zod/v4";

export const runtime = "nodejs";
export const maxDuration = 60;

const paramsSchema = z.object({ formId: z.string().min(1) });

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ formId: string }> },
) {
  try {
    const session = await auth.api.getSession({ headers: _request.headers });
    const userId = session?.user.id;
    const orgId = session?.session.activeOrganizationId;

    if (!userId || !orgId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = await getOrganizationRole(orgId, userId, { db });
    if (!roleHasPermission(role, { response: ["export"] })) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const { formId } = paramsSchema.parse(await context.params);

    const result = await buildFilledExcelDownload(
      { db },
      { formId, organizationId: orgId },
    );

    await recordAuditLog(
      {
        action: "spreadsheet.download",
        userId,
        organizationId: orgId,
        targetId: formId,
      },
      { db },
    );

    const safeName = result.fileName.replace(/[^\w.\- ]+/g, "_");

    return new Response(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(result.buffer.length),
        "X-ConvoForm-Conversation-Count": String(result.conversationCount),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof TRPCError) {
      return Response.json(
        { error: error.message },
        { status: trpcStatusToHttpStatus(error.code) },
      );
    }

    console.error("Filled Excel download failed", error);
    return Response.json(
      { error: "Could not build the filled Excel file." },
      { status: 500 },
    );
  }
}

function trpcStatusToHttpStatus(code: TRPCError["code"]): number {
  switch (code) {
    case "BAD_REQUEST":
    case "PARSE_ERROR":
      return 400;
    case "UNAUTHORIZED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    default:
      return 500;
  }
}
