import { describe, expect, it } from "bun:test";
import {
  isValidImageMagicBytes,
  isValidVideoMagicBytes,
} from "../src/videoValidation";

function bytes(...values: number[]) {
  return Buffer.from(values);
}

describe("video magic bytes", () => {
  it("accepts an MP4/MOV ftyp box", () => {
    expect(
      isValidVideoMagicBytes(
        bytes(0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70),
        "video/mp4",
      ),
    ).toBe(true);
    expect(
      isValidVideoMagicBytes(
        bytes(0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74),
        "video/quicktime",
      ),
    ).toBe(true);
  });

  it("accepts a WebM EBML header", () => {
    expect(
      isValidVideoMagicBytes(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x00), "video/webm"),
    ).toBe(true);
  });

  it("rejects a spoofed content type", () => {
    expect(
      isValidVideoMagicBytes(bytes(0x25, 0x50, 0x44, 0x46), "video/mp4"),
    ).toBe(false);
    expect(
      isValidVideoMagicBytes(
        bytes(0x00, 0x00, 0x00, 0x18, 0x66, 0x74),
        "video/mp4",
      ),
    ).toBe(false);
    expect(
      isValidVideoMagicBytes(bytes(0x1a, 0x45, 0xdf, 0xa3), "video/mp4"),
    ).toBe(false);
  });
});

describe("image magic bytes", () => {
  it("accepts JPEG and WebP posters", () => {
    expect(
      isValidImageMagicBytes(bytes(0xff, 0xd8, 0xff, 0xe0), "image/jpeg"),
    ).toBe(true);
    expect(
      isValidImageMagicBytes(
        bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50),
        "image/webp",
      ),
    ).toBe(true);
  });

  it("rejects a spoofed image content type", () => {
    expect(
      isValidImageMagicBytes(bytes(0x00, 0x00, 0x00, 0x18), "image/jpeg"),
    ).toBe(false);
    expect(
      isValidImageMagicBytes(bytes(0xff, 0xd8, 0xff, 0xe0), "image/webp"),
    ).toBe(false);
    expect(
      isValidImageMagicBytes(bytes(0x25, 0x50, 0x44, 0x46), "image/jpeg"),
    ).toBe(false);
  });
});
