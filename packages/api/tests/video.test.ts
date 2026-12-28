import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { VIDEO_LIMITS } from "@convoform/db/src/schema";
import { TRPCError } from "@trpc/server";
import {
  type VideoRouterDeps,
  createVideoRouter,
} from "../src/router/videoRouterFactory";

const tokenMock = mock(async () => ({ conversationId: "conv_1" }));
const rateLimitMock = mock(async () => undefined);
const analyticsTrackMock = mock(async () => undefined);

const storage = {
  getVideoPendingPrefix: mock(
    (input: {
      organizationId: string;
      formId: string;
      conversationId: string;
    }) =>
      `video-pending/${input.organizationId}/${input.formId}/${input.conversationId}`,
  ),
  getFinalVideoKey: mock((key: string) =>
    key.replace("video-pending/", "videos/"),
  ),
  createVideoUploadUrl: mock(async (input: { organizationId: string }) => ({
    key: `video-pending/${input.organizationId}/form_1/conv_1/abcdef123456.mp4`,
    url: "https://r2.example/video-put",
    headers: { "Content-Type": "video/mp4" },
    expiresInSeconds: 1800,
  })),
  createVideoThumbnailUploadUrl: mock(
    async (input: { organizationId: string }) => ({
      key: `video-pending/${input.organizationId}/form_1/conv_1/thumb123456.jpg`,
      url: "https://r2.example/thumb-put",
      headers: { "Content-Type": "image/jpeg" },
      expiresInSeconds: 1800,
    }),
  ),
  headObject: mock(async (key: string) =>
    key.endsWith(".jpg")
      ? { contentLength: 4000, contentType: "image/jpeg" }
      : { contentLength: 1000, contentType: "video/mp4" },
  ),
  readObjectPrefix: mock(async (key: string) =>
    key.endsWith(".jpg")
      ? Buffer.from([0xff, 0xd8, 0xff, 0xe0])
      : Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]),
  ),
  copyObject: mock(async () => undefined),
  deleteFile: mock(async () => undefined),
  getPlaybackUrl: mock(async () => "https://r2.example/playback"),
  getThumbnailUrl: mock(async () => "https://r2.example/thumb.jpg"),
};

const isValidVideoMagicBytes = (bytes: Uint8Array, mimeType: string) => {
  if (mimeType === "video/webm") {
    return (
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  }
  return (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  );
};

const isValidImageMagicBytes = (bytes: Uint8Array, mimeType: string) =>
  mimeType === "image/jpeg"
    ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : bytes[0] === 0x52 && bytes[8] === 0x57;

const fakeDeps: VideoRouterDeps = {
  fileStorageService:
    storage as unknown as VideoRouterDeps["fileStorageService"],
  analytics: { track: analyticsTrackMock },
  enforceRateLimit: { VIDEO_UPLOAD: rateLimitMock },
  assertConversationToken:
    tokenMock as unknown as VideoRouterDeps["assertConversationToken"],
  isValidVideoMagicBytes,
  isValidImageMagicBytes,
};

const router = createVideoRouter(fakeDeps);

const videoConfiguration = {
  inputType: "video" as const,
  inputConfiguration: {
    maxDurationSeconds: 60,
    camera: "choice" as const,
    allowGalleryUpload: true,
    quality: "standard" as const,
  },
};

const videoField = {
  id: "field_1",
  fieldName: "Feedback",
  fieldConfiguration: videoConfiguration,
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
  formFieldResponses: [videoField],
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
  mimeType: "video/mp4",
  sizeBytes: 1000,
  durationSeconds: 30,
};

const validVideoKey = "video-pending/org_1/form_1/conv_1/abcdef123456.mp4";
const validThumbnailKey = "video-pending/org_1/form_1/conv_1/thumb123456.jpg";

const validCompleteInput = {
  conversationId: "conv_1",
  fieldId: "field_1",
  key: validVideoKey,
  durationSeconds: 30,
};

describe("videoRouter createUpload", () => {
  beforeEach(() => {
    tokenMock.mockClear();
    rateLimitMock.mockClear();
    storage.createVideoUploadUrl.mockClear();
    storage.createVideoThumbnailUploadUrl.mockClear();
  });

  afterEach(() => {
    tokenMock.mockReset();
    tokenMock.mockImplementation(async () => ({ conversationId: "conv_1" }));
  });

  it("returns a pending key and optional thumbnail upload", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    const result = await caller.createUpload({
      ...validCreateInput,
      thumbnail: { mimeType: "image/jpeg", sizeBytes: 4000 },
    });

    expect(result.key).toBe(validVideoKey);
    expect(result.thumbnail?.key).toBe(validThumbnailKey);
    expect(storage.createVideoUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org_1",
        formId: "form_1",
        conversationId: "conv_1",
        mimeType: "video/mp4",
      }),
    );
  });

  it("strips codec parameters before signing", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await caller.createUpload({
      ...validCreateInput,
      mimeType: "video/webm;codecs=vp9,opus",
    });

    expect(storage.createVideoUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "video/webm" }),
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

  it("rejects a field that is not a video field", async () => {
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

  it("rejects a mime type outside the allow-list", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload({
        ...validCreateInput,
        mimeType: "video/x-matroska",
      }),
      "BAD_REQUEST",
    );
  });

  it("rejects a file above the 50 MB limit", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload({
        ...validCreateInput,
        sizeBytes: VIDEO_LIMITS.MAX_FILE_SIZE + 1,
      }),
      "BAD_REQUEST",
    );
  });

  it("rejects a duration above the snapshot limit plus tolerance", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload({
        ...validCreateInput,
        durationSeconds:
          videoConfiguration.inputConfiguration.maxDurationSeconds + 3,
      }),
      "BAD_REQUEST",
    );
  });

  it("rejects when the organization video quota is full", async () => {
    const { db } = createDbMock({
      usage: [{ total: VIDEO_LIMITS.MAX_STORAGE_PER_ORG }],
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createUpload(validCreateInput),
      "PRECONDITION_FAILED",
    );
  });
});

describe("videoRouter completeUpload", () => {
  beforeEach(() => {
    tokenMock.mockClear();
    storage.copyObject.mockClear();
    storage.deleteFile.mockClear();
    storage.headObject.mockClear();
    storage.readObjectPrefix.mockClear();
    storage.headObject.mockImplementation(async (key: string) =>
      key.endsWith(".jpg")
        ? { contentLength: 4000, contentType: "image/jpeg" }
        : { contentLength: 1000, contentType: "video/mp4" },
    );
    storage.readObjectPrefix.mockImplementation(async (key: string) =>
      key.endsWith(".jpg")
        ? Buffer.from([0xff, 0xd8, 0xff, 0xe0])
        : Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]),
    );
  });

  afterEach(() => {
    tokenMock.mockReset();
    tokenMock.mockImplementation(async () => ({ conversationId: "conv_1" }));
  });

  it("copies the video, deletes the pending object and stores a temporary expiry", async () => {
    const { db, getInsertedValues } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    const result = await caller.completeUpload(validCompleteInput);

    expect(result.fileId).toBe("file_1");
    expect(storage.copyObject).toHaveBeenCalledWith(
      validVideoKey,
      "videos/org_1/form_1/conv_1/abcdef123456.mp4",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validVideoKey);

    const values = getInsertedValues();
    expect(values).toMatchObject({
      storedPath: "videos/org_1/form_1/conv_1/abcdef123456.mp4",
      thumbnailPath: null,
      durationSeconds: 30,
      isDeleted: false,
    });
    expect(values?.expiresAt).toBeInstanceOf(Date);
    expect((values?.expiresAt as Date).getTime()).toBeGreaterThan(Date.now());
  });

  it("returns the existing file id on a retry", async () => {
    const { db } = createDbMock({ file: { id: "existing_file" } });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.completeUpload(validCompleteInput);

    expect(result.fileId).toBe("existing_file");
    expect(storage.copyObject).not.toHaveBeenCalled();
  });

  it("rejects a key outside the conversation prefix", async () => {
    const { db } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload({
        ...validCompleteInput,
        key: "video-pending/org_2/form_1/conv_1/abcdef123456.mp4",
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
        key: "video-pending/org_1/form_1/conv_1/bad name.mp4",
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
    expect(storage.deleteFile).toHaveBeenCalledWith(validVideoKey);
  });

  it("deletes the pending object when the size is out of range", async () => {
    const { db } = createDbMock();
    storage.headObject.mockResolvedValueOnce({
      contentLength: 0,
      contentType: "video/mp4",
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "BAD_REQUEST",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validVideoKey);
  });

  it("rejects a content type that does not match the extension", async () => {
    const { db } = createDbMock();
    storage.headObject.mockResolvedValueOnce({
      contentLength: 1000,
      contentType: "video/webm",
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "BAD_REQUEST",
    );
    expect(storage.deleteFile).toHaveBeenCalledWith(validVideoKey);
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
    expect(storage.deleteFile).toHaveBeenCalledWith(validVideoKey);
  });

  it("copies a valid thumbnail and stores its final key", async () => {
    const { db, getInsertedValues } = createDbMock();
    const caller = router.createCaller(createCtx(db));

    await caller.completeUpload({
      ...validCompleteInput,
      thumbnailKey: validThumbnailKey,
    });

    expect(storage.copyObject).toHaveBeenCalledWith(
      validThumbnailKey,
      "videos/org_1/form_1/conv_1/thumb123456.jpg",
    );
    expect(getInsertedValues()?.thumbnailPath).toBe(
      "videos/org_1/form_1/conv_1/thumb123456.jpg",
    );
  });

  it("keeps the video when the thumbnail is invalid", async () => {
    const { db, getInsertedValues } = createDbMock();
    storage.headObject.mockImplementation(async (key: string) =>
      key.endsWith(".jpg")
        ? { contentLength: 4000, contentType: "text/plain" }
        : { contentLength: 1000, contentType: "video/mp4" },
    );
    const caller = router.createCaller(createCtx(db));

    const result = await caller.completeUpload({
      ...validCompleteInput,
      thumbnailKey: validThumbnailKey,
    });

    expect(result.fileId).toBe("file_1");
    expect(getInsertedValues()?.thumbnailPath).toBeNull();
    expect(storage.deleteFile).toHaveBeenCalledWith(validThumbnailKey);
  });

  it("rejects the upload when the quota is full inside the lock", async () => {
    const { db, execute } = createDbMock({
      usage: [{ total: VIDEO_LIMITS.MAX_STORAGE_PER_ORG }],
    });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.completeUpload(validCompleteInput),
      "PRECONDITION_FAILED",
    );
    expect(execute).toHaveBeenCalled();
    expect(storage.deleteFile).toHaveBeenCalledWith(
      "videos/org_1/form_1/conv_1/abcdef123456.mp4",
    );
  });
});

describe("videoRouter organization scoping", () => {
  const file = {
    id: "file_1",
    originalName: "video-feedback.mp4",
    mimeType: "video/mp4",
    fileSize: 1000,
    durationSeconds: 30,
    downloadCount: 0,
    createdAt: new Date("2026-01-01"),
    expiresAt: null,
    isDeleted: false,
    storedPath: "videos/org_1/form_1/conv_1/video.mp4",
    thumbnailPath: "videos/org_1/form_1/conv_1/thumb.jpg",
  };

  it("returns metadata and a thumbnail URL for the owning organization", async () => {
    const { db } = createDbMock({ file });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.getMetadata({ fileId: "file_1" });

    expect(result.thumbnailUrl).toBe("https://r2.example/thumb.jpg");
    expect(storage.getThumbnailUrl).toHaveBeenCalledWith(file.thumbnailPath);
  });

  it("rejects metadata from another organization or a deleted file", async () => {
    const { db } = createDbMock({ file: null });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.getMetadata({ fileId: "file_1" }),
      "NOT_FOUND",
    );
  });

  it("returns a playback URL for the owning organization", async () => {
    const { db } = createDbMock({ file });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.getPlaybackUrl({ fileId: "file_1" });

    expect(result.playbackUrl).toBe("https://r2.example/playback");
    expect(storage.getPlaybackUrl).toHaveBeenCalledWith({
      storedPath: file.storedPath,
    });
  });

  it("rejects playback for another organization or a deleted file", async () => {
    const { db } = createDbMock({ file: null });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(
      caller.getPlaybackUrl({ fileId: "file_1" }),
      "NOT_FOUND",
    );
  });

  it("soft-deletes both the video and its thumbnail", async () => {
    const { db, getUpdatedValues } = createDbMock({ file });
    const caller = router.createCaller(createCtx(db));

    const result = await caller.delete({ fileId: "file_1" });

    expect(result.success).toBe(true);
    expect(getUpdatedValues()).toMatchObject({ isDeleted: true });
    expect(storage.deleteFile).toHaveBeenCalledWith(file.storedPath);
    expect(storage.deleteFile).toHaveBeenCalledWith(file.thumbnailPath);
  });

  it("rejects delete for another organization or a deleted file", async () => {
    const { db } = createDbMock({ file: null });
    const caller = router.createCaller(createCtx(db));

    await expectTrpcError(caller.delete({ fileId: "file_1" }), "NOT_FOUND");
  });
});
