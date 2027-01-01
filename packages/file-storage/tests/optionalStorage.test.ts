import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));

const R2_VARIABLES = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_DOMAIN",
];
const savedEnv = new Map(R2_VARIABLES.map((name) => [name, process.env[name]]));

function restoreEnv() {
  for (const [name, value] of savedEnv) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
}

// docker-compose passes unset variables as empty strings.
function clearEnv() {
  for (const name of R2_VARIABLES) {
    process.env[name] = "";
  }
}

clearEnv();
const { fileStorageService } = await import("../src/service");
const { resetR2Client } = await import("../src/client");
restoreEnv();

const photo = {
  organizationId: "org_1",
  formId: "form_1",
  conversationId: "conv_1",
  mimeType: "image/jpeg",
  sizeBytes: 1000,
};

describe("storage without R2 settings", () => {
  beforeEach(() => {
    clearEnv();
    resetR2Client();
  });

  afterEach(() => {
    restoreEnv();
    resetR2Client();
  });

  it("keeps helpers that do not touch R2 working", () => {
    expect(fileStorageService.getPhotoPendingPrefix(photo)).toBe(
      "photo-pending/org_1/form_1/conv_1",
    );
  });

  it("rejects an upload without naming the missing variables", async () => {
    const error = await fileStorageService
      .createPhotoUploadUrl(photo)
      .catch((error: Error) => error);

    expect(error).toMatchObject({
      name: "FileStorageNotConfiguredError",
      message: "File storage is not set up on this server.",
      cause: { errorType: "storage_not_configured" },
    });
  });

  it("rejects a partly configured server", async () => {
    process.env.R2_ACCOUNT_ID = "account";

    await expect(
      fileStorageService.getPlaybackUrl({ storedPath: "photos/a.jpg" }),
    ).rejects.toThrow("File storage is not set up on this server.");
  });

  it("signs uploads once the settings exist", async () => {
    process.env.R2_ACCOUNT_ID = "account";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_BUCKET_NAME = "bucket";

    const upload = await fileStorageService.createPhotoUploadUrl(photo);

    expect(new URL(upload.url).hostname).toBe(
      "bucket.account.r2.cloudflarestorage.com",
    );
  });
});
