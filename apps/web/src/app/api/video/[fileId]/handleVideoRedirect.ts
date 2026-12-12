import { z } from "zod/v4";

const paramsSchema = z.object({ fileId: z.string().min(1) });

export type VideoRedirectSession = {
  user: { id: string };
  session: { activeOrganizationId?: string | null };
} | null;

export type VideoRedirectDeps = {
  getSession: (headers: Headers) => Promise<VideoRedirectSession>;
  isOrganizationMember: (
    organizationId: string,
    userId: string,
  ) => Promise<boolean>;
  findFile: (input: {
    fileId: string;
    organizationId: string;
  }) => Promise<{ storedPath: string } | null>;
  getPlaybackUrl: (storedPath: string) => Promise<string>;
};

/**
 * Stable authenticated video link used by exports. It redirects to a
 * short-lived presigned R2 GET on every click, so the exported link never
 * expires. Extracted from the route so the response behaviour is testable
 * without booting Next or the storage SDK.
 */
export async function handleVideoRedirect(input: {
  headers: Headers;
  fileId: string;
  deps: VideoRedirectDeps;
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

  const playbackUrl = await input.deps.getPlaybackUrl(fileRecord.storedPath);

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
