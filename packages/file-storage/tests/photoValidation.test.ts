import { describe, expect, it } from "bun:test";
import { isValidPhotoMagicBytes } from "../src/photoValidation";

function bytes(...values: number[]) {
  return Buffer.from(values);
}

function fourCC(value: string) {
  return [...value].map((character) => character.charCodeAt(0));
}

function ftyp(majorBrand: string, compatibleBrands: string[] = []) {
  return bytes(
    0x00,
    0x00,
    0x00,
    0x18,
    ...fourCC("ftyp"),
    ...fourCC(majorBrand),
    0x00,
    0x00,
    0x00,
    0x00,
    ...compatibleBrands.flatMap((brand) => fourCC(brand)),
  );
}

describe("photo magic bytes", () => {
  it("accepts a JPEG signature", () => {
    expect(
      isValidPhotoMagicBytes(bytes(0xff, 0xd8, 0xff, 0xe0), "image/jpeg"),
    ).toBe(true);
  });

  it("accepts HEIC and HEIF ftyp boxes with common brands", () => {
    expect(isValidPhotoMagicBytes(ftyp("heic"), "image/heic")).toBe(true);
    expect(isValidPhotoMagicBytes(ftyp("heix"), "image/heic")).toBe(true);
    expect(isValidPhotoMagicBytes(ftyp("mif1"), "image/heif")).toBe(true);
    expect(isValidPhotoMagicBytes(ftyp("xxxx", ["heic"]), "image/heic")).toBe(
      true,
    );
  });

  it("rejects a spoofed content type", () => {
    expect(
      isValidPhotoMagicBytes(bytes(0x00, 0x00, 0x00, 0x18), "image/jpeg"),
    ).toBe(false);
    expect(
      isValidPhotoMagicBytes(bytes(0xff, 0xd8, 0xff, 0xe0), "image/heic"),
    ).toBe(false);
    expect(isValidPhotoMagicBytes(ftyp("mp42"), "image/heic")).toBe(false);
    expect(isValidPhotoMagicBytes(ftyp("heic"), "image/jpeg")).toBe(false);
    expect(
      isValidPhotoMagicBytes(bytes(0x89, 0x50, 0x4e, 0x47), "image/png"),
    ).toBe(false);
    expect(
      isValidPhotoMagicBytes(bytes(0x25, 0x50, 0x44, 0x46), "image/jpeg"),
    ).toBe(false);
  });
});
