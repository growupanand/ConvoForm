import { z } from "zod/v4";

const paramsSchema = z.object({ fileId: z.string().min(1) });

export type PhotoRedirectSession = {
  user: { id: string };
  session: { activeOrganizationId?: string | null };
} | null;

export type PhotoRedirectDeps = {
  getSession: (headers: Headers) => Promise<PhotoRedirectSession>;
  isOrganizationMember: (
    organizationId: string,
    userId: string,
  ) => Promise<boolean>;
  findFile: (input: {
    fileId: string;
    organizationId: string;
  }) => Promise<{ storedPath: string } | null>;
  getViewUrl: (storedPath: string) => Promise<string>;
  getDownloadUrl: (storedPath: string) => Promise<string>;
};

/**
 * Stable authenticated photo link used by exports. It redirects to a
 * short-lived presigned R2 GET on every click, so the exported link never
 * expires. `?download=1` forces an attachment response. Extracted from the
 * route so the response behaviour is testable without booting Next or the
 * storage SDK.
 */
export async function handlePhotoRedirect(input: {
  headers: Headers;
  fileId: string;
  download?: boolean;
  deps: PhotoRedirectDeps;
}): Promise<Response> {
  const session = await input.deps.getSession(input.headers);
  const userId = session?.user.id;
  const organizationId = session?.session.activeOrganizationId;

  if (!userId || !organizationId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const hasOrganizationAccess = await input.deps.isOrganizationMember(
    organizationId,
    userId,
  );

  if (!hasOrganizationAccess) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = paramsSchema.safeParse({ fileId: input.fileId });

  if (!parsed.success) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const fileRecord = await input.deps.findFile({
    fileId: parsed.data.fileId,
    organizationId,
  });

  if (!fileRecord) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const redirectUrl = input.download
    ? await input.deps.getDownloadUrl(fileRecord.storedPath)
    : await input.deps.getViewUrl(fileRecord.storedPath);

  // `Response.redirect()` returns a response with immutable headers, so build
  // the redirect ourselves to attach Cache-Control.
  return new Response(null, {
    status: 302,
    headers: {
      Location: redirectUrl,
      "Cache-Control": "private, no-store",
    },
  });
}
