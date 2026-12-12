import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { TRPCError } from "@trpc/server";

mock.module("@convoform/rate-limiter", () => ({
  enforceRateLimit: {
    CORE_CREATE: mock(async () => undefined),
    CORE_EDIT: mock(async () => undefined),
  },
}));

import { formFieldRouter } from "../src/router/formField";

const mockUserId = "user_123";
const mockOrgId = "org_123";
const mockFormId = "form_123";
const mockFieldId = "field_123";
const originalEnv = process.env;

const videoConfiguration = {
  inputType: "video" as const,
  inputConfiguration: {
    maxDurationSeconds: 60,
    camera: "choice" as const,
    allowGalleryUpload: false,
    quality: "standard" as const,
  },
};

function createCtx(db: unknown) {
  return {
    db,
    auth: { userId: mockUserId, orgId: mockOrgId },
    user: {},
    analytics: { track: mock(async () => undefined) },
  } as any;
}

function createFormFieldDbMock(options: {
  selectResults?: unknown[][];
  form?: unknown;
}) {
  const selectResults = [...(options.selectResults ?? [])];
  const selectLimit = mock(async () => selectResults.shift() ?? []);
  const selectWhere = mock(() => ({ limit: selectLimit }));
  const selectFrom = mock(() => ({ where: selectWhere }));
  const select = mock(() => ({ from: selectFrom }));

  const insertReturning = mock(async () => [
    {
      id: mockFieldId,
      formId: mockFormId,
      fieldName: "Intro video",
      fieldDescription: "Record a short introduction",
      fieldConfiguration: videoConfiguration,
    },
  ]);
  const insertValues = mock(() => ({ returning: insertReturning }));
  const insert = mock(() => ({ values: insertValues }));

  const updateReturning = mock(async () => [{}]);
  const updateWhere = mock(() => ({ returning: updateReturning }));
  const updateSet = mock(() => ({ where: updateWhere }));
  const update = mock(() => ({ set: updateSet }));

  return {
    db: {
      query: {
        form: {
          findFirst: mock(
            async () =>
              options.form ?? { formFieldsOrders: [], formFields: [] },
          ),
        },
      },
      select,
      insert,
      update,
    },
    insertValues,
    selectLimit,
    updateSet,
  };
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

describe("formFieldRouter video enforcement", () => {
  beforeEach(() => {
    process.env = { ...originalEnv, FEATURE_VIDEO_FIELD_BETA: "true" };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("creates the first video field when the flag is on", async () => {
    const { db, insertValues } = createFormFieldDbMock({
      selectResults: [[]],
    });
    const caller = formFieldRouter.createCaller(createCtx(db));

    await caller.createFormField({
      formId: mockFormId,
      fieldName: "Intro video",
      fieldDescription: "Record a short introduction",
      fieldConfiguration: videoConfiguration,
    });

    expect(insertValues).toHaveBeenCalledTimes(1);
  });

  it("rejects a second video field on the same form", async () => {
    const { db, insertValues } = createFormFieldDbMock({
      selectResults: [[{ id: "field_existing_video" }]],
    });
    const caller = formFieldRouter.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createFormField({
        formId: mockFormId,
        fieldName: "Second video",
        fieldDescription: "Another video",
        fieldConfiguration: videoConfiguration,
      }),
      "BAD_REQUEST",
    );

    expect(insertValues).not.toHaveBeenCalled();
  });

  it("rejects adding a video field when the flag is off", async () => {
    process.env.FEATURE_VIDEO_FIELD_BETA = "false";
    const { db, insertValues } = createFormFieldDbMock({
      selectResults: [[]],
    });
    const caller = formFieldRouter.createCaller(createCtx(db));

    await expectTrpcError(
      caller.createFormField({
        formId: mockFormId,
        fieldName: "Intro video",
        fieldDescription: "Record a short introduction",
        fieldConfiguration: videoConfiguration,
      }),
      "FORBIDDEN",
    );

    expect(insertValues).not.toHaveBeenCalled();
  });

  it("rejects editing an existing video field when the flag is off", async () => {
    process.env.FEATURE_VIDEO_FIELD_BETA = "false";
    const { db, updateSet } = createFormFieldDbMock({
      selectResults: [
        [
          {
            id: mockFieldId,
            formId: mockFormId,
            fieldConfiguration: videoConfiguration,
          },
        ],
      ],
    });
    const caller = formFieldRouter.createCaller(createCtx(db));

    await expectTrpcError(
      caller.updateFormField({
        id: mockFieldId,
        fieldName: "Intro video",
        fieldDescription: "Record a short introduction",
        fieldConfiguration: videoConfiguration,
      }),
      "FORBIDDEN",
    );

    expect(updateSet).not.toHaveBeenCalled();
  });

  it("allows changing a video field to text while the flag is off", async () => {
    process.env.FEATURE_VIDEO_FIELD_BETA = "false";
    const { db, updateSet } = createFormFieldDbMock({
      selectResults: [
        [
          {
            id: mockFieldId,
            formId: mockFormId,
            fieldConfiguration: videoConfiguration,
          },
        ],
      ],
    });
    const caller = formFieldRouter.createCaller(createCtx(db));

    await caller.updateFormField({
      id: mockFieldId,
      fieldName: "Intro video",
      fieldDescription: "Record a short introduction",
      fieldConfiguration: { inputType: "text", inputConfiguration: {} },
    });

    expect(updateSet).toHaveBeenCalledTimes(1);
  });
});
