import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { PHOTO_LIMITS } from "@convoform/db/src/schema";
import { TRPCError } from "@trpc/server";
import {
  type PhotoRouterDeps,
  createPhotoRouter,
} from "../src/router/photoRouterFactory";

const tokenMock = mock(async () => ({ conversationId: "conv_1" }));
const rateLimitMock = mock(async () => undefined);
const analyticsTrackMock = mock(async () => undefined);

const storage = {
  getPhotoPendingPrefix: mock(
    (input: {
      organizationId: string;
      formId: string;
      conversationId: string;
    }) =>
      `photo-pending/${input.organizationId}/${input.formId}/${input.conversationId}`,
  ),
  getFinalPhotoKey: mock((key: string) =>
    key.replace("photo-pending/", "photos/"),
  ),
  createPhotoUploadUrl: mock(async (input: { organizationId: string }) => ({
    key: `photo-pending/${input.organizationId}/form_1/conv_1/abcdef123456.jpg`,
    url: "https://r2.example/photo-put",
    headers: { "Content-Type": "image/jpeg" },
    expiresInSeconds: 1800,
  })),
  headObject: mock(async () => ({
    contentLength: 1000,
    contentType: "image/jpeg",
  })),
  readObjectPrefix: mock(async () => Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
  copyObject: mock(async () => undefined),
  deleteFile: mock(async () => undefined),
  getPlaybackUrl: mock(async () => "https://r2.example/view"),
  getDownloadUrl: mock(async () => "https://r2.example/download"),
};

const isValidPhotoMagicBytes = (bytes: Uint8Array, mimeType: string) => {
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  return (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  );
};

const fakeDeps: PhotoRouterDeps = {
  fileStorageService:
    storage as unknown as PhotoRouterDeps["fileStorageService"],
  analytics: { track: analyticsTrackMock },
  enforceRateLimit: { PHOTO_UPLOAD: rateLimitMock },
  assertConversationToken:
    tokenMock as unknown as PhotoRouterDeps["assertConversationToken"],
  isValidPhotoMagicBytes,
};

const router = createPhotoRouter(fakeDeps);

const photoConfiguration = {
  inputType: "photo" as const,
  inputConfiguration: {
    source: "both" as const,
    camera: "choice" as const,
  },
};

const photoField = {
  id: "field_1",
  fieldName: "ID photo",
  fieldConfiguration: photoConfiguration,
};

const textField = {
  id: "field_1",
  fieldName: "Name",
  fieldConfiguration: {
    inputType: "text" as const,
    inputConfiguration: {},
  },
};

const conversation = {
  id: "conv_1",
  formId: "form_1",
  organizationId: "org_1",
  finishedAt: null as Date | null,
  metaData: { isOwnerPreview: true } as Record<string, unknown>,
  formFieldResponses: [photoField],
};

type DbOptions = {
  conversation?: unknown;
  form?: unknown;
  file?: unknown;
  usage?: unknown;
  inserted?: unknown;
};

function createDbMock(options: DbOptions = {}) {
  let insertedValues: Record<string, unknown> | undefined;
  let updatedValues: Record<string, unknown> | undefined;

  const conversationFindFirst = mock(
    async () => options.conversation ?? conversation,
  );
  const formFindFirst = mock(async () => options.form ?? { isPublished: true });
  const fileFindFirst = mock(async () => options.file ?? null);

  const usageWhere = mock(async () => options.usage ?? [{ total: 0 }]);
  const usageFrom = mock(() => ({ where: usageWhere }));
  const select = mock(() => ({ from: usageFrom }));

  const insertReturning = mock(async () => [
    options.inserted ?? { id: "file_1", fileSize: 1000 },
  ]);
  const insertValues = mock((values: Record<string, unknown>) => {
    insertedValues = values;
    return { returning: insertReturning };
  });
  const insert = mock(() => ({ values: insertValues }));

  const updateWhere = mock(async () => []);
  const updateSet = mock((values: Record<string, unknown>) => {
    updatedValues = values;
    return { where: updateWhere };
  });
  const update = mock(() => ({ set: updateSet }));

  const execute = mock(async () => []);

  const db: Record<string, any> = {
    query: {
      conversation: { findFirst: conversationFindFirst },
      form: { findFirst: formFindFirst },
      fileUpload: { findFirst: fileFindFirst },
    },
    select,
    insert,
    update,
    execute,
    transaction: mock(async (callback: (tx: unknown) => unknown) =>
      callback(db),
    ),
  };

  return {
    db,
    conversationFindFirst,
    formFindFirst,
    fileFindFirst,
    select,
    usageWhere,
    insertValues,
    insertReturning,
    updateSet,
    updateWhere,
    execute,
    getInsertedValues: () => insertedValues,
    getUpdatedValues: () => updatedValues,
  };
}

function createCtx(db: unknown, orgId = "org_1", orgRole = "owner") {
  return {
    db,
    headers: new Headers({ "x-conversation-token": "token" }),
    auth: { userId: "user_1", orgId, orgRole },
    user: { id: "user_1" },
    analytics: { track: analyticsTrackMock },
  } as any;
}

async function expectTrpcError(
  promise: Promise<unknown>,
  code: TRPCError["code"],
) {
  let error: unknown;

  try {
    await promise;
  } catch (caughtError) {
    error = caughtError;
  }

  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe(code);
}

const validCreateInput = {
  conversationId: "conv_1",
  fieldId: "field_1",
  mimeType: "image/jpeg",
  sizeBytes: 1000,
};

const validPhotoKey = "photo-pending/org_1/form_1/conv_1/abcdef123456.jpg";

const validCompleteInput = {
  conversationId: "conv_1",
  fieldId: "field_1",
  key: validPhotoKey,
};

describe("photoRouter createUpload", () => {
  beforeEach(() => {
    tokenMock.mockClear();
    rateLimitMock.mockClear();
    analyticsTrackMock.mockClear();
    storage.createPhotoUploadUrl.mockClear();
  });

  afterEach(() => {
    tokenMock.mockReset();
    tokenMock.mockImplementation(async () => ({ conversationId: "conv_1" }));
  });

  it("returns a pending photo key and tracks the upload", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    const result = await caller.createUpload(validCreateInput);

    expect(result.key).toBe(validPhotoKey);
    expect(storage.createPhotoUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org_1",
        formId: "form_1",
        conversationId: "conv_1",
        mimeType: "image/jpeg",
        sizeBytes: 1000,
      }),
    );
    expect(analyticsTrackMock).toHaveBeenCalledWith(
      "photo:create",
      expect.objectContaining({
        properties: expect.objectContaining({
          fieldId: "field_1",
          mimeType: "image/jpeg",
        }),
      }),
    );
  });

  it("accepts HEIC and HEIF fallback uploads", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await caller.createUpload({ ...validCreateInput, mimeType: "image/heic" });
    await caller.createUpload({ ...validCreateInput, mimeType: "image/heif" });

    expect(storage.createPhotoUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "image/heic" }),
    );
    expect(storage.createPhotoUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "image/heif" }),
    );
  });

  it("rejects a missing conversation token", async () => {
    tokenMock.mockRejectedValueOnce(
      new TRPCError({ code: "UNAUTHORIZED", message: "No token" }),
    );
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload(validCreateInput),
      "UNAUTHORIZED",
    );
  });

  it("rejects a field that is not a photo field", async () => {
    const { db } = createDbMock({
      conversation: { ...conversation, formFieldResponses: [textField] },
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(caller.createUpload(validCreateInput), "BAD_REQUEST");
  });

  it("rejects a finished conversation", async () => {
    const { db } = createDbMock({
      conversation: { ...conversation, finishedAt: new Date() },
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(caller.createUpload(validCreateInput), "BAD_REQUEST");
  });

  it("rejects an unpublished form", async () => {
    const { db } = createDbMock({
      conversation: { ...conversation, metaData: {} },
      form: { isPublished: false },
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(caller.createUpload(validCreateInput), "BAD_REQUEST");
  });

  it("tracks a failed upload without the error message", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload({ ...validCreateInput, mimeType: "image/gif" }),
      "BAD_REQUEST",
    );

    expect(analyticsTrackMock).toHaveBeenCalledTimes(1);
    expect(analyticsTrackMock).toHaveBeenCalledWith("fileUpload:failed", {
      distinctId: "conv_1",
      groups: { organization: "org_1" },
      properties: expect.objectContaining({
        uploadType: "photo",
        stage: "create_upload",
        errorType: "bad_request",
        fieldId: "field_1",
        fieldType: "photo",
        fieldIndex: 0,
        formId: "form_1",
        conversationId: "conv_1",
      }),
    });
  });

  it("does not track a request without a valid conversation token", async () => {
    tokenMock.mockImplementationOnce(async () => {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    });
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload(validCreateInput),
      "UNAUTHORIZED",
    );
    expect(analyticsTrackMock).not.toHaveBeenCalled();
  });

  it("rejects a mime type outside the allow-list", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload({ ...validCreateInput, mimeType: "image/gif" }),
      "BAD_REQUEST",
    );
    await expectTrpcError(
      caller.createUpload({ ...validCreateInput, mimeType: "image/png" }),
      "BAD_REQUEST",
    );
  });

  it("rejects a photo above the 10 MB upload cap", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload({
        ...validCreateInput,
        sizeBytes: PHOTO_LIMITS.MAX_UPLOAD_SIZE + 1,
      }),
      "BAD_REQUEST",
    );
  });

  it("rejects when the organization photo quota is full", async () => {
    const { db } = createDbMock({
      usage: [{ total: PHOTO_LIMITS.MAX_STORAGE_PER_ORG }],
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload(validCreateInput),
      "PRECONDITION_FAILED",
    );
  });
});

describe("photoRouter completeUpload", () => {
  beforeEach(() => {
    tokenMock.mockClear();
    analyticsTrackMock.mockClear();
    storage.copyObject.mockClear();
    storage.deleteFile.mockClear();
    storage.headObject.mockClear();
    storage.readObjectPrefix.mockClear();
    storage.headObject.mockImplementation(async () => ({
      contentLength: 1000,
      contentType: "image/jpeg",
    }));
    storage.readObjectPrefix.mockImplementation(async () =>
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    );
  });

  afterEach(() => {
    tokenMock.mockReset();
    tokenMock.mockImplementation(async () => ({ conversationId: "conv_1" }));
  });

  it("copies the photo, deletes the pending object and stores a temporary expiry", async () => {
    const { db, getInsertedValues, execute } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    const result = await caller.completeUpload(validCompleteInput);

    expect(result.fileId).toBe("file_1");
    expect(storage.copyObject).toHaveBeenCalledWith(
      validPhotoKey,
      "photos/org_1/form_1/conv_1/abcdef123456.jpg",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validPhotoKey);
    expect(execute).toHaveBeenCalled();

    const values = getInsertedValues();
    expect(values).toMatchObject({
      storedPath: "photos/org_1/form_1/conv_1/abcdef123456.jpg",
      mimeType: "image/jpeg",
      thumbnailPath: null,
      isDeleted: false,
    });
    expect(values?.expiresAt).toBeInstanceOf(Date);
    expect((values?.expiresAt as Date).getTime()).toBeGreaterThan(Date.now());
    expect(analyticsTrackMock).toHaveBeenCalledWith(
      "photo:complete",
      expect.objectContaining({
        properties: expect.objectContaining({ fileId: "file_1" }),
      }),
    );
  });

  it("returns the existing file id on a retry", async () => {
    const { db } = createDbMock({ file: { id: "existing_file" } });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.completeUpload(validCompleteInput);

    expect(result.fileId).toBe("existing_file");
    expect(storage.copyObject).not.toHaveBeenCalled();
  });

  it("keeps the saved photo when analytics fails after commit", async () => {
    const consoleError = spyOn(console, "error").mockImplementation(
      () => undefined,
    );
    const { db } = createDbMock();
    analyticsTrackMock.mockRejectedValueOnce(new Error("PostHog unavailable"));
    const caller = router.createCaller(createCtx(db));

    try {
      const result = await caller.completeUpload(validCompleteInput);

      expect(result.fileId).toBe("file_1");
      expect(storage.copyObject).toHaveBeenCalledWith(
        validPhotoKey,
        "photos/org_1/form_1/conv_1/abcdef123456.jpg",
      );
      // The pending object is cleaned up once, but the saved final object is
      // never deleted when analytics fails.
      expect(storage.deleteFile).toHaveBeenCalledTimes(1);
      expect(storage.deleteFile).toHaveBeenCalledWith(validPhotoKey);
      expect(storage.deleteFile).not.toHaveBeenCalledWith(
        "photos/org_1/form_1/conv_1/abcdef123456.jpg",
      );
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("rejects a key outside the conversation prefix", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload({
        ...validCompleteInput,
        key: "photo-pending/org_2/form_1/conv_1/abcdef123456.jpg",
      }),
      "BAD_REQUEST",
    );
  });

  it("rejects a key with an invalid filename", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload({
        ...validCompleteInput,
        key: "photo-pending/org_1/form_1/conv_1/bad name.jpg",
      }),
      "BAD_REQUEST",
    );
    await expectTrpcError(
      caller.completeUpload({
        ...validCompleteInput,
        key: "photo-pending/org_1/form_1/conv_1/abcdef123456.png",
      }),
      "BAD_REQUEST",
    );
  });

  it("deletes the pending object when HeadObject cannot find it", async () => {
    const { db } = createDbMock();
    storage.headObject.mockResolvedValueOnce(null);
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "BAD_REQUEST",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validPhotoKey);
  });

  it("deletes the pending object when the size is out of range", async () => {
    const { db } = createDbMock();
    storage.headObject.mockResolvedValueOnce({
      contentLength: 0,
      contentType: "image/jpeg",
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "BAD_REQUEST",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validPhotoKey);
  });

  it("rejects a content type that does not match the extension", async () => {
    const { db } = createDbMock();
    storage.headObject.mockResolvedValueOnce({
      contentLength: 1000,
      contentType: "image/webp",
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "BAD_REQUEST",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validPhotoKey);
  });

  it("rejects magic bytes that do not match the content type", async () => {
    const { db } = createDbMock();
    storage.readObjectPrefix.mockResolvedValueOnce(
      Buffer.from([0x25, 0x50, 0x44, 0x46]),
    );
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "BAD_REQUEST",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validPhotoKey);
  });

  it("accepts a HEIC original with matching extension and magic bytes", async () => {
    const { db, getInsertedValues } = createDbMock();
    const heicKey = "photo-pending/org_1/form_1/conv_1/abcdef123456.heic";
    storage.headObject.mockResolvedValueOnce({
      contentLength: 2000,
      contentType: "image/heic",
    });
    storage.readObjectPrefix.mockResolvedValueOnce(
      Buffer.from([
        0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
      ]),
    );
    const caller = router.createCaller(createCtx(db));

    const result = await caller.completeUpload({
      ...validCompleteInput,
      key: heicKey,
    });

    expect(result.fileId).toBe("file_1");
    expect(getInsertedValues()).toMatchObject({
      storedPath: "photos/org_1/form_1/conv_1/abcdef123456.heic",
      mimeType: "image/heic",
    });
  });

  it("rejects the upload when the quota is full inside the lock", async () => {
    const { db, execute } = createDbMock({
      usage: [{ total: PHOTO_LIMITS.MAX_STORAGE_PER_ORG }],
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "PRECONDITION_FAILED",
    );
    expect(execute).toHaveBeenCalled();
    expect(storage.deleteFile).toHaveBeenCalledWith(
      "photos/org_1/form_1/conv_1/abcdef123456.jpg",
    );
  });
});

describe("photoRouter organization scoping", () => {
  const file = {
    id: "file_1",
    originalName: "photo-id-photo.jpg",
    mimeType: "image/jpeg",
    fileSize: 1000,
    downloadCount: 0,
    createdAt: new Date("2026-01-01"),
    expiresAt: null,
    isDeleted: false,
    storedPath: "photos/org_1/form_1/conv_1/photo.jpg",
    thumbnailPath: null,
  };

  it("returns metadata and a view URL for the owning organization", async () => {
    const { db } = createDbMock({ file });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.getMetadata({ fileId: "file_1" });

    expect(result).toMatchObject({
      id: "file_1",
      originalName: file.originalName,
      mimeType: "image/jpeg",
      fileSize: 1000,
      isDeleted: false,
      viewUrl: "https://r2.example/view",
    });
    expect(storage.getPlaybackUrl).toHaveBeenCalledWith(
      expect.objectContaining({ storedPath: file.storedPath }),
    );
  });

  it("returns a deleted photo without signing a view URL", async () => {
    storage.getPlaybackUrl.mockClear();
    const { db } = createDbMock({ file: { ...file, isDeleted: true } });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.getMetadata({ fileId: "file_1" });

    expect(result.isDeleted).toBe(true);
    expect(result.viewUrl).toBeNull();
    expect(storage.getPlaybackUrl).not.toHaveBeenCalled();
  });

  it("rejects metadata from another organization or a missing file", async () => {
    const { db } = createDbMock({ file: null });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.getMetadata({ fileId: "file_1" }),
      "NOT_FOUND",
    );
  });

  it("returns a view URL for the owning organization", async () => {
    const { db } = createDbMock({ file });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.getViewUrl({ fileId: "file_1" });

    expect(result.viewUrl).toBe("https://r2.example/view");
    expect(storage.getPlaybackUrl).toHaveBeenCalledWith(
      expect.objectContaining({ storedPath: file.storedPath }),
    );
  });

  it("rejects a view URL for another organization or a deleted file", async () => {
    const { db } = createDbMock({ file: null });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(caller.getViewUrl({ fileId: "file_1" }), "NOT_FOUND");
  });

  it("soft-deletes the photo and its storage object", async () => {
    const { db, getUpdatedValues } = createDbMock({ file });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.delete({ fileId: "file_1" });

    expect(result.success).toBe(true);
    expect(getUpdatedValues()).toMatchObject({ isDeleted: true });
    expect(storage.deleteFile).toHaveBeenCalledWith(file.storedPath);
    expect(analyticsTrackMock).toHaveBeenCalledWith(
      "photo:delete",
      expect.objectContaining({
        properties: expect.objectContaining({ fileId: "file_1" }),
      }),
    );
  });

  it("rejects delete for another organization or a deleted file", async () => {
    const { db } = createDbMock({ file: null });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(caller.delete({ fileId: "file_1" }), "NOT_FOUND");
  });
});
