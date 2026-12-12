import { describe, expect, it } from "bun:test";
import {
  VIDEO_MIME_CANDIDATES,
  formatRemainingTime,
  getRecorderConstraints,
  getRecorderOptions,
  getRecorderVideoDimensions,
  getVideoPosterCrop,
  getVideoSizeSoftStopBytes,
  hasReachedVideoSizeSoftStop,
  pickSupportedVideoMimeType,
} from "./videoRecorderHelpers";

describe("video poster crop", () => {
  it("keeps a 16:9 source untouched", () => {
    expect(getVideoPosterCrop(1280, 720)).toEqual({
      sx: 0,
      sy: 0,
      sw: 1280,
      sh: 720,
    });
  });

  it("center-crops a wider source", () => {
    expect(getVideoPosterCrop(1920, 720)).toEqual({
      sx: 320,
      sy: 0,
      sw: 1280,
      sh: 720,
    });
  });

  it("center-crops a taller source", () => {
    expect(getVideoPosterCrop(720, 1280)).toEqual({
      sx: 0,
      sy: 437.5,
      sw: 720,
      sh: 405,
    });
  });

  it("returns null for empty dimensions", () => {
    expect(getVideoPosterCrop(0, 720)).toBeNull();
    expect(getVideoPosterCrop(1280, 0)).toBeNull();
  });
});

describe("video recorder helpers", () => {
  it("prefers MP4, then VP9 WebM, then VP8 WebM", () => {
    expect(pickSupportedVideoMimeType(() => true)).toBe(
      VIDEO_MIME_CANDIDATES[0],
    );
    expect(
      pickSupportedVideoMimeType((mime) => !mime.startsWith("video/mp4")),
    ).toBe("video/webm;codecs=vp9,opus");
    expect(
      pickSupportedVideoMimeType(
        (mime) => !(mime.includes("vp9") || mime.startsWith("video/mp4")),
      ),
    ).toBe("video/webm;codecs=vp8,opus");
  });

  it("returns an empty string when nothing is supported", () => {
    expect(pickSupportedVideoMimeType(() => false)).toBe("");
  });

  it("uses ideal dimensions for each quality preset", () => {
    expect(getRecorderVideoDimensions("standard")).toEqual({
      width: 854,
      height: 480,
    });
    expect(getRecorderVideoDimensions("hd")).toEqual({
      width: 1280,
      height: 720,
    });
  });

  it("maps camera and quality into recording constraints", () => {
    expect(
      getRecorderConstraints({ quality: "hd", camera: "environment" }),
    ).toEqual({
      video: {
        facingMode: "environment",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: true,
    });

    expect(
      getRecorderConstraints({ quality: "standard", camera: "choice" }).video
        .facingMode,
    ).toBe("user");
  });

  it("sets explicit bitrates instead of relying on browser defaults", () => {
    expect(
      getRecorderOptions({ quality: "standard", mimeType: "video/mp4" }),
    ).toEqual({
      mimeType: "video/mp4",
      videoBitsPerSecond: 1_000_000,
      audioBitsPerSecond: 64_000,
    });
    expect(
      getRecorderOptions({ quality: "hd", mimeType: "video/webm" }),
    ).toEqual({
      mimeType: "video/webm",
      videoBitsPerSecond: 2_000_000,
      audioBitsPerSecond: 64_000,
    });
  });

  it("soft-stops at 90% of 50 MB", () => {
    expect(getVideoSizeSoftStopBytes()).toBe(47_185_920);
    expect(hasReachedVideoSizeSoftStop(47_185_919)).toBe(false);
    expect(hasReachedVideoSizeSoftStop(47_185_920)).toBe(true);
  });

  it("formats the remaining time", () => {
    expect(formatRemainingTime(0)).toBe("0:00");
    expect(formatRemainingTime(9)).toBe("0:09");
    expect(formatRemainingTime(60)).toBe("1:00");
    expect(formatRemainingTime(125)).toBe("2:05");
  });
});
