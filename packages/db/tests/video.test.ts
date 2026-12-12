import { describe, expect, it } from "bun:test";
import { videoFieldConfigurationSchema } from "../src/schema/formFields/validation";
import {
  VIDEO_LIMITS,
  estimateVideoSizeBytes,
  formatVideoAnswerForExport,
  getThumbnailFileExtension,
  getVideoAnswerPath,
  getVideoFileExtension,
  isAllowedThumbnailMimeType,
  isAllowedVideoMimeType,
  normalizeVideoMimeType,
  videoInputConfigSchema,
} from "../src/schema/formFields/video";

describe("video input config", () => {
  it("fills the defaults", () => {
    const parsed = videoInputConfigSchema.parse({});

    expect(parsed).toEqual({
      helpText: undefined,
      maxDurationSeconds: 60,
      camera: "choice",
      allowGalleryUpload: false,
      quality: "standard",
    });
  });

  it("accepts every supported camera and quality", () => {
    for (const camera of ["user", "environment", "choice"] as const) {
      for (const quality of ["standard", "hd"] as const) {
        const result = videoInputConfigSchema.safeParse({ camera, quality });
        expect(result.success).toBe(true);
      }
    }
  });

  it("rejects durations outside 15-180 seconds", () => {
    expect(
      videoInputConfigSchema.safeParse({ maxDurationSeconds: 14 }).success,
    ).toBe(false);
    expect(
      videoInputConfigSchema.safeParse({ maxDurationSeconds: 181 }).success,
    ).toBe(false);
  });

  it("rejects unknown camera and quality values", () => {
    expect(videoInputConfigSchema.safeParse({ camera: "side" }).success).toBe(
      false,
    );
    expect(videoInputConfigSchema.safeParse({ quality: "4k" }).success).toBe(
      false,
    );
  });

  it("accepts a full field configuration", () => {
    const parsed = videoFieldConfigurationSchema.parse({
      inputType: "video",
      inputConfiguration: {},
    });

    expect(parsed.inputConfiguration.maxDurationSeconds).toBe(60);
  });
});

describe("video mime helpers", () => {
  it("strips codec parameters", () => {
    expect(normalizeVideoMimeType("video/webm;codecs=vp9,opus")).toBe(
      "video/webm",
    );
  });

  it("accepts the allow-list and rejects anything else", () => {
    expect(isAllowedVideoMimeType("video/mp4")).toBe(true);
    expect(isAllowedVideoMimeType("video/quicktime")).toBe(true);
    expect(isAllowedVideoMimeType("video/x-matroska")).toBe(false);
    expect(isAllowedVideoMimeType("application/pdf")).toBe(false);
  });

  it("maps mime types to storage extensions", () => {
    expect(getVideoFileExtension("video/mp4;codecs=avc1")).toBe("mp4");
    expect(getVideoFileExtension("video/webm")).toBe("webm");
    expect(getVideoFileExtension("video/quicktime")).toBe("mov");
  });

  it("uses a 50 MB and 1 GB limit", () => {
    expect(VIDEO_LIMITS.MAX_FILE_SIZE).toBe(50 * 1024 * 1024);
    expect(VIDEO_LIMITS.MAX_STORAGE_PER_ORG).toBe(1024 * 1024 * 1024);
  });

  it("accepts JPEG/WebP posters and maps their extensions", () => {
    expect(isAllowedThumbnailMimeType("image/jpeg")).toBe(true);
    expect(isAllowedThumbnailMimeType("image/webp;charset=binary")).toBe(true);
    expect(isAllowedThumbnailMimeType("image/png")).toBe(false);
    expect(isAllowedThumbnailMimeType("video/mp4")).toBe(false);
    expect(getThumbnailFileExtension("image/jpeg")).toBe("jpg");
    expect(getThumbnailFileExtension("image/webp")).toBe("webp");
  });

  it("keeps posters well below the video limit", () => {
    expect(VIDEO_LIMITS.MAX_THUMBNAIL_SIZE).toBe(1024 * 1024);
    expect(VIDEO_LIMITS.MAX_THUMBNAIL_SIZE).toBeLessThan(
      VIDEO_LIMITS.MAX_FILE_SIZE,
    );
  });
});

describe("video export formatter", () => {
  it("returns a stable link for video answers only", () => {
    expect(getVideoAnswerPath("file_123")).toBe("/api/video/file_123");
    expect(formatVideoAnswerForExport("file_123", "video")).toBe(
      "/api/video/file_123",
    );
    expect(
      formatVideoAnswerForExport("file_123", "video", "https://example.com/"),
    ).toBe("https://example.com/api/video/file_123");
    expect(formatVideoAnswerForExport("file_123", "fileUpload")).toBe(
      "file_123",
    );
  });
});

describe("video size estimate", () => {
  it("scales with duration and quality", () => {
    expect(estimateVideoSizeBytes(60, "standard")).toBeLessThan(
      estimateVideoSizeBytes(60, "hd"),
    );
    expect(estimateVideoSizeBytes(120, "standard")).toBeGreaterThan(
      estimateVideoSizeBytes(60, "standard"),
    );
  });
});
