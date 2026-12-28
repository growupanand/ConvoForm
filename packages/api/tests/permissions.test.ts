import { describe, expect, it, mock } from "bun:test";

import { roleHasPermission } from "../src/lib/permissions";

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

const { appRouter } = await import("../src/router/root");
const { createCaller } = await import("../src/trpc");

/**
 * Mutations that do not change organization data, so they are not limited to
 * owners and admins. Everything else must reject a read-only member.
 */
const OPEN_MUTATIONS = [
  // Respondents, guarded by a conversation token.
  "conversation.generateInsights",
  "conversation.updateInProgressStatus",
  "fileUpload.uploadFile",
  "photo.completeUpload",
  "photo.createUpload",
  "video.completeUpload",
  "video.createUpload",
  // Public demo on the marketing site, rate limited.
  "aiFormGeneration.generateFields",
  // Server to server, guarded by a signature.
  "email.sendFormResponse",
  "integration.sync",
  // The caller's own account.
  "email.sendContinueOnDesktop",
  "integration.disconnect",
  // Reads that return a short-lived download link.
  "fileUpload.getDownloadUrl",
  "video.getDownloadUrl",
];

const procedures = appRouter._def.procedures as unknown as Record<
  string,
  { _def: { type: string } }
>;
const mutations = Object.keys(procedures).filter(
  (path) => procedures[path]?._def.type === "mutation",
);

function createCtx(orgRole: string | null, query: object = {}) {
  return {
    db: { query },
    auth: { userId: "user_1", orgId: "org_1", orgRole, session: null },
    user: { id: "user_1" },
    headers: new Headers(),
  } as never;
}

function call(path: string, ctx: never, input: unknown = {}) {
  const caller = createCaller(appRouter)(ctx) as unknown as Record<
    string,
    Record<string, (input: unknown) => Promise<unknown>>
  >;
  const [router, procedure] = path.split(".") as [string, string];
  // biome-ignore lint/style/noNonNullAssertion: paths come from the router
  return caller[router]![procedure]!(input);
}

describe("roleHasPermission", () => {
  it("lets only owners rename or delete the organization", () => {
    for (const action of ["update", "delete"] as const) {
      expect(roleHasPermission("owner", { organization: [action] })).toBe(true);
      expect(roleHasPermission("admin", { organization: [action] })).toBe(
        false,
      );
      expect(roleHasPermission("member", { organization: [action] })).toBe(
        false,
      );
    }
  });

  it("lets members export responses and nothing else", () => {
    expect(roleHasPermission("member", { response: ["export"] })).toBe(true);
    expect(roleHasPermission("member", { response: ["delete"] })).toBe(false);
    expect(roleHasPermission("member", { form: ["update"] })).toBe(false);
    expect(roleHasPermission("member", { member: ["update"] })).toBe(false);
    expect(roleHasPermission("member", { invitation: ["create"] })).toBe(false);
  });

  it("keeps member management for owners and admins", () => {
    for (const role of ["owner", "admin", "member, admin"]) {
      expect(
        roleHasPermission(role, { member: ["update"], invitation: ["create"] }),
      ).toBe(true);
    }
  });

  it("denies missing and unknown roles", () => {
    for (const role of [null, undefined, "", "billing-admin"]) {
      expect(roleHasPermission(role, { response: ["export"] })).toBe(false);
    }
  });
});

describe("mutations", () => {
  it("only lists open mutations that exist", () => {
    expect(OPEN_MUTATIONS.filter((path) => !mutations.includes(path))).toEqual(
      [],
    );
  });

  for (const path of mutations.filter((p) => !OPEN_MUTATIONS.includes(p))) {
    it(`${path} rejects a member and lets an admin past the role check`, async () => {
      await expect(call(path, createCtx("member"))).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      // An empty input fails later, on validation, once the role is accepted.
      const adminError = await call(path, createCtx("admin")).then(
        () => null,
        (error) => error,
      );
      expect(adminError?.code).not.toBe("FORBIDDEN");
    });
  }
});

describe("organization scoping", () => {
  const noForm = { form: { findFirst: mock(async () => undefined) } };

  it("does not attach a sheet to another organization's form", async () => {
    const integrationFindFirst = mock(async () => ({ id: "integration_1" }));

    await expect(
      call(
        "integration.manage",
        createCtx("owner", {
          ...noForm,
          integration: { findFirst: integrationFindFirst },
        }),
        { formId: "form_other", provider: "google_sheets", enabled: true },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(integrationFindFirst).not.toHaveBeenCalled();
  });

  it("does not list another organization's form integrations", async () => {
    await expect(
      call("integration.listForForm", createCtx("owner", noForm), {
        formId: "form_other",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("never returns tokens with a form's integrations", async () => {
    const result = await call(
      "integration.listForForm",
      createCtx("member", {
        form: { findFirst: async () => ({ id: "form_1" }) },
        formIntegration: {
          findMany: async () => [
            {
              id: "form_integration_1",
              enabled: true,
              config: { spreadsheetId: "sheet_1", temporaryAccessToken: "tok" },
              integration: { provider: "google_sheets" },
            },
          ],
        },
      }),
      { formId: "form_1" },
    );

    expect(result).toEqual([
      {
        id: "form_integration_1",
        enabled: true,
        config: { spreadsheetId: "sheet_1" },
        integration: { provider: "google_sheets" },
      },
    ]);
  });
});
