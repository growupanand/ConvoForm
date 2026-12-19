import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhotoDownloadTile, PhotoLoadErrorCard } from "./fileDisplay";

const metadata = {
  id: "file_1",
  originalName: "photo.heic",
  mimeType: "image/heic",
  fileSize: 2048,
  downloadCount: 0,
  uploadedAt: new Date("2026-01-01"),
  expiresAt: null,
  isDeleted: false,
  viewUrl: null,
};

describe("photo response trigger ids", () => {
  it("passes triggerId to the thumbnail HEIC download tile", () => {
    const html = renderToStaticMarkup(
      createElement(PhotoDownloadTile, {
        fileId: "file_1",
        metadata,
        display: "thumbnail",
        triggerId: "photo-view-0-id-photo",
      }),
    );

    expect(html).toContain('id="photo-view-0-id-photo"');
    expect(html).toContain("data-photo-download-tile");
  });

  it("passes triggerId to the chat HEIC download tile", () => {
    const html = renderToStaticMarkup(
      createElement(PhotoDownloadTile, {
        fileId: "file_1",
        metadata,
        display: "chat",
        triggerId: "photo-view-0-id-photo",
      }),
    );

    expect(html).toContain('id="photo-view-0-id-photo"');
    expect(html).toContain("data-chat-media");
  });

  it("passes triggerId to the photo load error card retry trigger", () => {
    const html = renderToStaticMarkup(
      createElement(PhotoLoadErrorCard, {
        fileId: "file_1",
        metadata: { ...metadata, mimeType: "image/jpeg" },
        onRetry: () => undefined,
        isRetrying: false,
        triggerId: "photo-view-0-id-photo",
      }),
    );

    expect(html).toContain('id="photo-view-0-id-photo"');
    expect(html).toContain("data-photo-load-error");
  });
});
