import { describe, expect, it, mock } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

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
  "fileUpload.uploadFile",
  "photo.completeUpload",
  "photo.createUpload",
  "video.completeUpload",
  "video.createUpload",
  // Public demo on the marketing site, rate limited.
  "aiFormGeneration.generateFields",
  // Only writes the audit log. Members may export responses.
  "conversation.recordExport",
  // Server to server, guarded by a signature.
  "email.sendFormResponse",
  "integration.sync",
  // The caller's own account.
  "email.sendContinueOnDesktop",
  // Reads that return a short-lived download link.
  "fileUpload.getDownloadUrl",
  "video.getDownloadUrl",
];

/** The role check depends on the data, so these have their own tests below. */
const CONDITIONAL_MUTATIONS = ["integration.disconnect"];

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
    expect(
      [...OPEN_MUTATIONS, ...CONDITIONAL_MUTATIONS].filter(
        (path) => !mutations.includes(path),
      ),
    ).toEqual([]);
  });

  for (const path of mutations.filter(
    (p) => !OPEN_MUTATIONS.includes(p) && !CONDITIONAL_MUTATIONS.includes(p),
  )) {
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
              integration: { provider: "google_sheets", userId: "user_2" },
            },
          ],
        },
        organizationMember: { findFirst: async () => undefined },
      }),
      { formId: "form_1" },
    );

    expect(result).toEqual([
      {
        id: "form_integration_1",
        enabled: true,
        config: { spreadsheetId: "sheet_1" },
        integration: { provider: "google_sheets" },
        // Shown in the form settings, because `sync` skips this connection.
        isOwnerInOrganization: false,
      },
    ]);
  });
});

describe("integration.disconnect", () => {
  /** `role` is the caller's role in the organization that owns the form. */
  async function disconnect(
    role: string | null,
    links: { form?: boolean; spreadsheet?: boolean },
  ) {
    const deleteWhere = mock(async () => undefined);
    const ctx = createCtx("member", {
      integration: { findFirst: async () => ({ id: "integration_1" }) },
      formIntegration: {
        findMany: async () =>
          links.form
            ? [{ id: "link_1", form: { organizationId: "org_2" } }]
            : [],
      },
      formSpreadsheet: {
        findMany: async () =>
          links.spreadsheet ? [{ organizationId: "org_2" }] : [],
      },
      organizationMember: {
        findFirst: async () => (role ? { role } : undefined),
      },
    }) as { db: Record<string, unknown> };
    ctx.db.delete = () => ({ where: deleteWhere });

    const error = await call("integration.disconnect", ctx as never, {
      provider: "google_sheets",
    }).then(
      () => null,
      (error) => error.code,
    );

    return { error, deleted: deleteWhere.mock.calls.length > 0 };
  }

  for (const links of [{ form: true }, { spreadsheet: true }]) {
    const name = Object.keys(links)[0];

    it(`stops a member whose connection is linked to a ${name}`, async () => {
      expect(await disconnect("member", links)).toEqual({
        error: "FORBIDDEN",
        deleted: false,
      });
    });

    it(`lets an admin disconnect one linked to a ${name}`, async () => {
      expect(await disconnect("admin", links)).toEqual({
        error: null,
        deleted: true,
      });
    });

    it(`ignores a ${name} in an organization the person left`, async () => {
      expect(await disconnect(null, links)).toEqual({
        error: null,
        deleted: true,
      });
    });
  }

  it("lets a member disconnect an unused connection", async () => {
    expect(await disconnect("member", {})).toEqual({
      error: null,
      deleted: true,
    });
  });
});

describe("integration.manage", () => {
  it("replaces links of people who can no longer manage integrations", async () => {
    const roles: Record<string, string | undefined> = {
      user_admin: "admin",
      user_member: "member",
      user_left: undefined,
    };
    const lookups = Object.values(roles);
    const link = (id: string, userId: string, provider = "google_sheets") => ({
      id,
      integration: { userId, provider },
    });
    const deleted = mock(async (_condition: unknown) => undefined);
    const ctx = createCtx("owner", {
      form: { findFirst: async () => ({ id: "form_1" }) },
      integration: { findFirst: async () => ({ id: "integration_mine" }) },
      formIntegration: {
        findFirst: async () => undefined,
        findMany: async () => [
          link("link_admin", "user_admin"),
          link("link_member", "user_member"),
          link("link_left", "user_left"),
          link("link_other_provider", "user_left", "other"),
        ],
      },
      organizationMember: {
        // Roles are looked up in the order of the links above.
        findFirst: async () => {
          const role = lookups.shift();
          return role ? { role } : undefined;
        },
      },
    }) as { db: Record<string, unknown> };
    ctx.db.insert = () => ({ values: async () => undefined });
    ctx.db.delete = () => ({ where: deleted });

    await call("integration.manage", ctx as never, {
      formId: "form_1",
      provider: "google_sheets",
      enabled: true,
    });

    const { params } = new PgDialect().sqlToQuery(
      deleted.mock.calls[0]?.[0] as SQL,
    );
    expect(params).toEqual(["link_member", "link_left"]);
  });

  it("never stores the token of the Google Picker", async () => {
    const { GoogleSheetsProvider } = await import("@convoform/integration");
    const openPicked = mock(async () => undefined);
    GoogleSheetsProvider.prototype.openPickedSpreadsheet = openPicked;
    process.env.GOOGLE_CLIENT_ID = "id";
    process.env.GOOGLE_CLIENT_SECRET = "secret";
    process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/callback";

    const saved: unknown[] = [];
    const ctx = createCtx("owner", {
      form: { findFirst: async () => ({ id: "form_1" }) },
      integration: { findFirst: async () => ({ id: "integration_1" }) },
      formIntegration: {
        findFirst: async () => ({
          id: "link_1",
          config: { spreadsheetId: "old", temporaryAccessToken: "old-token" },
        }),
        findMany: async () => [],
      },
    }) as { db: Record<string, unknown> };
    ctx.db.update = () => ({
      set: (values: unknown) => {
        saved.push(values);
        return { where: async () => undefined };
      },
    });

    await call("integration.manage", ctx as never, {
      formId: "form_1",
      provider: "google_sheets",
      enabled: true,
      config: { spreadsheetId: "sheet_1", temporaryAccessToken: "new-token" },
    });

    expect(openPicked).toHaveBeenCalledWith("sheet_1", "new-token");
    expect(saved).toEqual([
      { enabled: true, config: { spreadsheetId: "sheet_1" } },
    ]);
  });
});
