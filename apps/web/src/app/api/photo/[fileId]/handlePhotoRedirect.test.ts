import { describe, expect, it, mock } from "bun:test";
import {
  type PhotoRedirectDeps,
  handlePhotoRedirect,
} from "./handlePhotoRedirect";

function createDeps(overrides: Partial<PhotoRedirectDeps> = {}) {
  return {
    getSession: mock(async () => ({
      user: { id: "user_1" },
      session: { activeOrganizationId: "org_1" },
    })),
    isOrganizationMember: mock(async () => true),
    findFile: mock(async () => ({
      storedPath: "photos/org_1/form_1/conv_1/photo.jpg",
    })),
    getViewUrl: mock(async () => "https://r2.example/view"),
    getDownloadUrl: mock(async () => "https://r2.example/download"),
    ...overrides,
  } satisfies PhotoRedirectDeps;
}

const headers = new Headers();

describe("handlePhotoRedirect", () => {
  it("returns 401 when there is no session", async () => {
    const response = await handlePhotoRedirect({
      headers,
      fileId: "file_1",
      deps: createDeps({ getSession: mock(async () => null) }),
    });

    expect(response.status).toBe(401);
  });

  it("returns 403 when the user is not an organization member", async () => {
    const response = await handlePhotoRedirect({
      headers,
      fileId: "file_1",
      deps: createDeps({ isOrganizationMember: mock(async () => false) }),
    });

    expect(response.status).toBe(403);
  });

  it("returns 404 when the file is not a photo in the organization", async () => {
    const response = await handlePhotoRedirect({
      headers,
      fileId: "file_1",
      deps: createDeps({ findFile: mock(async () => null) }),
    });

    expect(response.status).toBe(404);
  });

  it("returns 404 for an empty file id", async () => {
    const deps = createDeps();
    const response = await handlePhotoRedirect({
      headers,
      fileId: "",
      deps,
    });

    expect(response.status).toBe(404);
    expect(deps.findFile).not.toHaveBeenCalled();
  });

  it("returns a 302 with a private no-store redirect to the view URL", async () => {
    const deps = createDeps();
    const response = await handlePhotoRedirect({
      headers,
      fileId: "file_1",
      deps,
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://r2.example/view");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(deps.getViewUrl).toHaveBeenCalledWith(
      "photos/org_1/form_1/conv_1/photo.jpg",
    );
    expect(deps.getDownloadUrl).not.toHaveBeenCalled();
  });

  it("forces a download when download is requested", async () => {
    const deps = createDeps();
    const response = await handlePhotoRedirect({
      headers,
      fileId: "file_1",
      download: true,
      deps,
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://r2.example/download",
    );
    expect(deps.getDownloadUrl).toHaveBeenCalledWith(
      "photos/org_1/form_1/conv_1/photo.jpg",
    );
    expect(deps.getViewUrl).not.toHaveBeenCalled();
  });
});
