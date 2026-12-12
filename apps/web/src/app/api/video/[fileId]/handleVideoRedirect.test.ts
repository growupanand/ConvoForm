import { describe, expect, it, mock } from "bun:test";
import {
  type VideoRedirectDeps,
  handleVideoRedirect,
} from "./handleVideoRedirect";

function createDeps(overrides: Partial<VideoRedirectDeps> = {}) {
  return {
    getSession: mock(async () => ({
      user: { id: "user_1" },
      session: { activeOrganizationId: "org_1" },
    })),
    isOrganizationMember: mock(async () => true),
    findFile: mock(async () => ({
      storedPath: "videos/org_1/form_1/conv_1/video.mp4",
    })),
    getPlaybackUrl: mock(async () => "https://r2.example/playback"),
    ...overrides,
  } satisfies VideoRedirectDeps;
}

const headers = new Headers();

describe("handleVideoRedirect", () => {
  it("returns 401 when there is no session", async () => {
    const response = await handleVideoRedirect({
      headers,
      fileId: "file_1",
      deps: createDeps({ getSession: mock(async () => null) }),
    });

    expect(response.status).toBe(401);
  });

  it("returns 403 when the user is not an organization member", async () => {
    const response = await handleVideoRedirect({
      headers,
      fileId: "file_1",
      deps: createDeps({ isOrganizationMember: mock(async () => false) }),
    });

    expect(response.status).toBe(403);
  });

  it("returns 404 when the file is not in the organization", async () => {
    const response = await handleVideoRedirect({
      headers,
      fileId: "file_1",
      deps: createDeps({ findFile: mock(async () => null) }),
    });

    expect(response.status).toBe(404);
  });

  it("returns a 302 with an immutable-cache-safe redirect", async () => {
    const deps = createDeps();
    const response = await handleVideoRedirect({
      headers,
      fileId: "file_1",
      deps,
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://r2.example/playback",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(deps.getPlaybackUrl).toHaveBeenCalledWith(
      "videos/org_1/form_1/conv_1/video.mp4",
    );
  });
});
