import { auth } from "@convoform/api";
import { isOrganizationMember } from "@convoform/api/src/actions/organization/isOrganizationMember";
import { db } from "@convoform/db";
import { fileStorageService } from "@convoform/file-storage";
import type { NextRequest } from "next/server";
import { z } from "zod/v4";

export const runtime = "nodejs";

const paramsSchema = z.object({ fileId: z.string().min(1) });

/**
 * Stable authenticated link used by CSV, spreadsheet, email and webhook
 * exports. It redirects to a short-lived presigned R2 GET on every click, so
 * the exported link itself never expires.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers });
  const userId = session?.user.id;
  const orgId = session?.session.activeOrganizationId;

  if (!userId || !orgId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const hasOrganizationAccess = await isOrganizationMember(orgId, userId, {
    db,
  });
  if (!hasOrganizationAccess) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = paramsSchema.safeParse(await context.params);
  if (!parsed.success) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const fileRecord = await db.query.fileUpload.findFirst({
    where: (file, { and, eq, like }) =>
      and(
        eq(file.id, parsed.data.fileId),
        eq(file.organizationId, orgId),
        eq(file.isDeleted, false),
        like(file.mimeType, "video/%"),
      ),
    columns: { storedPath: true },
  });

  if (!fileRecord) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const playbackUrl = await fileStorageService.getPlaybackUrl({
    storedPath: fileRecord.storedPath,
  });

  // `Response.redirect()` returns a response with immutable headers, so build
  // the redirect ourselves to attach Cache-Control.
  return new Response(null, {
    status: 302,
    headers: {
      Location: playbackUrl,
      "Cache-Control": "private, no-store",
    },
  });
}
