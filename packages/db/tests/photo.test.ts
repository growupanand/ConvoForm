import { describe, expect, it } from "bun:test";
import type { FieldConfiguration, FormField } from "../src/schema";
import {
  INPUT_TYPES,
  INPUT_TYPES_MAP,
} from "../src/schema/formFields/constants";
import {
  PHOTO_ACCEPT_ATTRIBUTE,
  PHOTO_LIMITS,
  PHOTO_UPLOAD_ACCEPT_ATTRIBUTE,
  formatPhotoAnswerForExport,
  getPhotoAnswerPath,
  getPhotoFileExtension,
  isAllowedPhotoInputMimeType,
  isAllowedPhotoUploadMimeType,
  isHeicOrHeifMimeType,
  isPhotoStoredPath,
  normalizePhotoMimeType,
  photoInputConfigSchema,
} from "../src/schema/formFields/photo";
import {
  fieldConfigurationSchema,
  photoFieldConfigurationSchema,
} from "../src/schema/formFields/validation";
import { collectTranslatableStrings } from "../src/schema/forms/translations";

describe("photo input config", () => {
  it("fills the defaults", () => {
    const parsed = photoInputConfigSchema.parse({});

    expect(parsed).toEqual({
      helpText: undefined,
      source: "both",
      camera: "choice",
    });
  });

  it("accepts every supported source and camera", () => {
    for (const source of ["both", "camera", "upload"] as const) {
      for (const camera of ["user", "environment", "choice"] as const) {
        const result = photoInputConfigSchema.safeParse({ source, camera });
        expect(result.success).toBe(true);
      }
    }
  });

  it("rejects unknown source and camera values", () => {
    expect(
      photoInputConfigSchema.safeParse({ source: "gallery" }).success,
    ).toBe(false);
    expect(photoInputConfigSchema.safeParse({ camera: "side" }).success).toBe(
      false,
    );
  });

  it("accepts a full field configuration in the schema union", () => {
    const parsed = photoFieldConfigurationSchema.parse({
      inputType: "photo",
      inputConfiguration: {},
    });

    expect(parsed.inputConfiguration.source).toBe("both");
    expect(
      fieldConfigurationSchema.safeParse({
        inputType: "photo",
        inputConfiguration: { source: "camera", camera: "environment" },
      }).success,
    ).toBe(true);
  });

  it("is a save-exact input type with the expected map entry", () => {
    expect(INPUT_TYPES).toContain("photo");
    expect(INPUT_TYPES_MAP.photo).toEqual({
      name: "Photo",
      description: "Respondent takes or uploads a photo",
      saveExactValue: true,
    });
  });

  it("uses the documented photo limits", () => {
    expect(PHOTO_LIMITS.MAX_UPLOAD_SIZE).toBe(10 * 1024 * 1024);
    expect(PHOTO_LIMITS.MAX_INPUT_SIZE).toBe(30 * 1024 * 1024);
    expect(PHOTO_LIMITS.MAX_EDGE_PX).toBe(2048);
    expect(PHOTO_LIMITS.JPEG_QUALITY).toBe(0.85);
    expect(PHOTO_LIMITS.MAX_STORAGE_PER_ORG).toBe(1024 * 1024 * 1024);
    expect(PHOTO_LIMITS.UNANSWERED_PHOTO_RETENTION_MS).toBe(
      24 * 60 * 60 * 1000,
    );
  });
});

describe("photo mime and path helpers", () => {
  it("normalizes mime parameters", () => {
    expect(normalizePhotoMimeType("image/jpeg; charset=binary")).toBe(
      "image/jpeg",
    );
    expect(normalizePhotoMimeType(undefined)).toBe("");
  });

  it("separates browser input types from server upload types", () => {
    for (const mime of [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
    ]) {
      expect(isAllowedPhotoInputMimeType(mime)).toBe(true);
    }

    expect(isAllowedPhotoUploadMimeType("image/png")).toBe(false);
    expect(isAllowedPhotoUploadMimeType("image/webp")).toBe(false);
    expect(isAllowedPhotoUploadMimeType("image/heic")).toBe(true);
    expect(isAllowedPhotoUploadMimeType("image/heif")).toBe(true);
    expect(isAllowedPhotoUploadMimeType("application/pdf")).toBe(false);
  });

  it("detects HEIC/HEIF mimes", () => {
    expect(isHeicOrHeifMimeType("image/heic")).toBe(true);
    expect(isHeicOrHeifMimeType("image/heif")).toBe(true);
    expect(isHeicOrHeifMimeType("image/jpeg")).toBe(false);
    expect(isHeicOrHeifMimeType("image/heic-sequence")).toBe(true);
  });

  it("maps mime types to storage extensions", () => {
    expect(getPhotoFileExtension("image/jpeg")).toBe("jpg");
    expect(getPhotoFileExtension("image/heic")).toBe("heic");
    expect(getPhotoFileExtension("image/heif")).toBe("heif");
    expect(getPhotoFileExtension("image/png")).toBe("png");
  });

  it("keeps native capture broad while narrowing the gallery picker", () => {
    expect(PHOTO_ACCEPT_ATTRIBUTE).toBe("image/*");
    expect(PHOTO_UPLOAD_ACCEPT_ATTRIBUTE).toContain("image/jpeg");
    expect(PHOTO_UPLOAD_ACCEPT_ATTRIBUTE).toContain("image/heic");
    expect(PHOTO_UPLOAD_ACCEPT_ATTRIBUTE).not.toBe("image/*");
  });

  it("identifies photo rows by their storage prefix", () => {
    expect(isPhotoStoredPath("photos/org_1/form_1/conv_1/abc.jpg")).toBe(true);
    expect(isPhotoStoredPath("uploads/org_1/form_1/abc.jpg")).toBe(false);
    expect(isPhotoStoredPath("videos/org_1/form_1/conv_1/abc.mp4")).toBe(false);
    expect(isPhotoStoredPath(null)).toBe(false);
  });

  it("collects photo help text as a translatable string", () => {
    const field: FormField = {
      id: "field_photo",
      createdAt: new Date(),
      updatedAt: new Date(),
      formId: "form_1",
      fieldName: "ID photo",
      fieldDescription: "Take a clear photo of your ID",
      fieldConfiguration: {
        inputType: "photo",
        inputConfiguration: {
          helpText: "Use good lighting",
          source: "both",
          camera: "choice",
        },
      },
    };

    const strings = collectTranslatableStrings(
      {
        welcomeScreenTitle: "Welcome",
        welcomeScreenMessage: "Fill this in",
        welcomeScreenCTALabel: "Start",
      },
      [field],
    );

    expect(strings).toContainEqual(
      expect.objectContaining({
        path: "fields.field_photo.helpText",
        text: "Use good lighting",
      }),
    );
  });

  it("does not leak the raw id in exports", () => {
    const inputConfiguration: FieldConfiguration = {
      inputType: "photo",
      inputConfiguration: { source: "both", camera: "choice" },
    };
    expect(inputConfiguration.inputType).toBe("photo");
    expect(getPhotoAnswerPath("file_123")).toBe("/api/photo/file_123");
    expect(formatPhotoAnswerForExport("file_123", "photo")).toBe(
      "/api/photo/file_123",
    );
    expect(
      formatPhotoAnswerForExport("file_123", "photo", "https://example.com/"),
    ).toBe("https://example.com/api/photo/file_123");
    expect(formatPhotoAnswerForExport("file_123", "video")).toBe("file_123");
    expect(formatPhotoAnswerForExport("file_123", "fileUpload")).toBe(
      "file_123",
    );
  });
});
