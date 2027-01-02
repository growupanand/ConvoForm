import { describe, expect, it } from "bun:test";
import { decodeUploadedDocument } from "../src/lib/uploadedDocument";

const pdf = Buffer.from("%PDF-1.7 content");
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

function upload(bytes: Buffer, fileType: string, fileSize = bytes.length) {
  return decodeUploadedDocument({
    fileBuffer: bytes.toString("base64"),
    fileSize,
    fileType,
  });
}

describe("decodeUploadedDocument", () => {
  it("accepts a PDF and a JPEG", () => {
    expect(upload(pdf, "application/pdf")).toEqual(pdf);
    expect(upload(jpeg, "image/jpeg")).toEqual(jpeg);
  });

  it("rejects a declared size that is not the real size", () => {
    expect(() => upload(pdf, "application/pdf", 1)).toThrow(
      "could not be read",
    );
  });

  it("rejects content that is not the declared type", () => {
    expect(() => upload(jpeg, "application/pdf")).toThrow("not a valid");
    expect(() => upload(Buffer.from("<html>"), "image/jpeg")).toThrow(
      "not a valid",
    );
  });
});
