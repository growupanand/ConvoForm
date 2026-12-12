import { auth } from "@convoform/api";
import { isOrganizationMember } from "@convoform/api/src/actions/organization/isOrganizationMember";
import { db } from "@convoform/db";
import { fileStorageService } from "@convoform/file-storage";
import type { NextRequest } from "next/server";
import { handleVideoRedirect } from "./handleVideoRedirect";

export const runtime = "nodejs";

/**
 * Stable authenticated link used by CSV, spreadsheet, email and webhook
 * exports. It redirects to a short-lived presigned R2 GET on every click, so
 * the exported link itself never expires.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> },
) {
  const { fileId } = await context.params;

  return handleVideoRedirect({
    headers: request.headers,
    fileId,
    deps: {
      getSession: (headers) => auth.api.getSession({ headers }),
      isOrganizationMember: (organizationId, userId) =>
        isOrganizationMember(organizationId, userId, { db }),
      findFile: async ({ fileId, organizationId }) => {
        const file = await db.query.fileUpload.findFirst({
          where: (file, { and, eq, like }) =>
            and(
              eq(file.id, fileId),
              eq(file.organizationId, organizationId),
              eq(file.isDeleted, false),
              like(file.mimeType, "video/%"),
            ),
          columns: { storedPath: true },
        });

        return file ?? null;
      },
      getPlaybackUrl: (storedPath) =>
        fileStorageService.getPlaybackUrl({ storedPath }),
    },
  });
}
