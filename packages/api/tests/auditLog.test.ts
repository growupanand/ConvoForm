import { describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));
// The real module needs storage credentials as soon as it is imported.
const storageConstants = await import("@convoform/file-storage/constants");
mock.module("@convoform/file-storage", () => ({
  ...storageConstants,
  fileStorageService: {},
  isValidImageMagicBytes: mock(),
  isValidPhotoMagicBytes: mock(),
  isValidVideoMagicBytes: mock(),
}));

const { AUDITED_PROCEDURES, describeAuditedInput } = await import(
  "../src/lib/auditLog"
);
const { recordAuthAuditLog } = await import("../src/lib/authAuditLog");
const { appRouter } = await import("../src/router/root");
const { createCaller } = await import("../src/trpc");

function createDb({ insertFails = false, hasForm = true } = {}) {
  const rows: Record<string, unknown>[] = [];
  const db = {
    insert: () => ({
      values: async (row: Record<string, unknown>) => {
        if (insertFails) throw new Error("table is missing");
        rows.push(row);
      },
    }),
    query: {
      form: {
        findFirst: async () => (hasForm ? { id: "form_1" } : undefined),
      },
    },
  };
  return { db: db as never, rows };
}

function recordExport(db: never) {
  return createCaller(appRouter)({
    db,
    auth: {
      userId: "user_1",
      orgId: "org_1",
      orgRole: "member",
      session: null,
    },
    user: { id: "user_1" },
    headers: new Headers(),
  } as never).conversation.recordExport({ formId: "form_1" });
}

describe("audit log of procedures", () => {
  it("only lists procedures that exist", () => {
    const procedures = Object.keys(appRouter._def.procedures);

    expect(
      [...AUDITED_PROCEDURES].filter((path) => !procedures.includes(path)),
    ).toEqual([]);
  });

  it("records who did what after it succeeded", async () => {
    const { db, rows } = createDb();
    await recordExport(db);

    expect(rows).toEqual([
      {
        action: "conversation.recordExport",
        userId: "user_1",
        organizationId: "org_1",
        targetId: "form_1",
        details: null,
      },
    ]);
  });

  it("records nothing when the action fails", async () => {
    const { db, rows } = createDb({ hasForm: false });

    await expect(recordExport(db)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(rows).toEqual([]);
  });

  it("does not undo an action when the record can't be written", async () => {
    const { db } = createDb({ insertFails: true });

    await expect(recordExport(db)).resolves.toEqual({ success: true });
  });

  it("keeps ids and switches, never other input", () => {
    expect(
      describeAuditedInput({
        formId: "form_1",
        provider: "google_sheets",
        enabled: true,
        url: "https://example.com/secret",
        channelConfig: { botToken: "123:abc" },
        config: { temporaryAccessToken: "token" },
      }),
    ).toEqual({
      targetId: "form_1",
      details: { enabled: true, provider: "google_sheets" },
    });
  });
});

describe("audit log of organization changes", () => {
  const event = {
    userId: "user_owner",
    activeOrganizationId: "org_1",
    returned: { id: "member_1" },
  };

  it("records the person who changed a role, without an email address", async () => {
    const { db, rows } = createDb();
    await recordAuthAuditLog(
      {
        ...event,
        path: "/organization/update-member-role",
        body: { memberId: "member_1", role: "admin" },
      },
      { db },
    );
    await recordAuthAuditLog(
      {
        ...event,
        path: "/organization/invite-member",
        body: { email: "new@example.com", role: "member" },
        returned: { id: "invitation_1", organizationId: "org_1" },
      },
      { db },
    );

    expect(rows).toEqual([
      {
        action: "member.updateRole",
        userId: "user_owner",
        organizationId: "org_1",
        targetId: "member_1",
        details: { role: "admin" },
      },
      {
        action: "member.invite",
        userId: "user_owner",
        organizationId: "org_1",
        targetId: "invitation_1",
        details: { role: "member" },
      },
    ]);
  });

  it("skips failed requests and other endpoints", async () => {
    const { db, rows } = createDb();
    await recordAuthAuditLog(
      {
        ...event,
        path: "/organization/remove-member",
        body: {},
        returned: new Error("FORBIDDEN"),
      },
      { db },
    );
    await recordAuthAuditLog(
      { ...event, path: "/get-session", body: {} },
      { db },
    );

    expect(rows).toEqual([]);
  });
});
