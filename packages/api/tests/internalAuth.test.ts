import { beforeEach, describe, expect, it, mock } from "bun:test";
import { encrypt, signInternalRequest } from "@convoform/common";

const secret = "test-internal-secret";
const encryptionKey = "test-encryption-key";

const sendFormResponseEmailMock = mock(() => Promise.resolve());
const onResponseMock = mock(() => Promise.resolve(undefined));

process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/callback";

mock.module("@convoform/db/src/env", () => ({
  env: { DATABASE_URL: "postgresql://localhost/test" },
  databaseEnvSchema: {},
}));

mock.module("../src/env", () => ({
  env: {
    INTERNAL_EMAIL_API_SECRET: secret,
    ENCRYPTION_KEY: encryptionKey,
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  },
}));

mock.module("@convoform/email", () => ({
  sendFormResponseEmail: sendFormResponseEmailMock,
  sendContinueOnDesktopEmail: mock(() => Promise.resolve()),
  sendMagicLinkEmail: mock(() => Promise.resolve()),
  sendOrganizationInvitationEmail: mock(() => Promise.resolve()),
}));

mock.module("@convoform/integration", () => ({
  GoogleSheetsProvider: class {
    onResponse(...args: unknown[]) {
      return onResponseMock(...args);
    }
  },
  GoogleSheetsClient: class {},
  createGoogleOAuthClient: () => ({}),
  columnIndexToLetter: (index: number) => {
    let remaining = index;
    let letters = "";
    while (remaining >= 0) {
      letters = String.fromCharCode(65 + (remaining % 26)) + letters;
      remaining = Math.floor(remaining / 26) - 1;
    }
    return letters;
  },
}));

const { emailRouter } = await import("../src/router/email");
const { integrationRouter } = await import("../src/router/integration");

const rawBody = JSON.stringify({ json: { responseId: "conv_1" } });

const requestUrl = "http://localhost:3000/api/trpc/internal";
const sign = (body: string) =>
  signInternalRequest({ method: "POST", url: requestUrl, body }, secret);

function buildContext(options: {
  db: unknown;
  rawBody?: string;
  signature?: string;
}) {
  const headers = new Headers();
  if (options.signature) {
    headers.set("X-ConvoForm-Signature", options.signature);
  }

  return {
    db: options.db,
    auth: { userId: null, orgId: null },
    user: null,
    headers,
    req: new Request(requestUrl, { method: "POST" }),
    rawBody: options.rawBody,
  } as any;
}

const finishedConversation = {
  id: "conv_1",
  formId: "form_1",
  transcript: [
    { role: "user" as const, content: "Hello" },
    { role: "assistant" as const, content: "Hi there" },
  ],
  formFieldResponses: [{ fieldName: "Name", fieldValue: "Ada" }],
  metaData: { ipAddress: "203.0.113.10" },
  finishedAt: new Date("2026-01-01T10:00:00.000Z"),
  createdAt: new Date("2026-01-01T09:55:00.000Z"),
};

function createEmailDbMock(
  row: Record<string, unknown> | null = {
    ...finishedConversation,
    formName: "Contact form",
    formOwnerId: "user_creator",
    organizationId: "org_1",
  },
  members: { userId: string; role: string; email: string }[] = [
    { userId: "user_owner", role: "owner", email: "owner@example.com" },
    { userId: "user_creator", role: "admin", email: "creator@example.com" },
  ],
) {
  const limit = mock(() => Promise.resolve(row ? [row] : []));
  const orderBy = mock(() => Promise.resolve(members));

  return {
    select: mock().mockReturnValue({
      from: mock().mockReturnValue({
        innerJoin: mock().mockReturnValue({
          where: mock().mockReturnValue({ limit, orderBy }),
        }),
      }),
    }),
  };
}

function createIntegrationDbMock({
  conversation = finishedConversation,
  formIntegrations = [] as unknown[],
  isMember = true,
} = {}) {
  return {
    query: {
      conversation: {
        findFirst: mock(() => Promise.resolve(conversation)),
      },
      formIntegration: {
        findMany: mock(() => Promise.resolve(formIntegrations)),
      },
      form: {
        findFirst: mock(() =>
          Promise.resolve({
            id: conversation.formId,
            name: "Contact form",
            organizationId: "org_1",
          }),
        ),
      },
      organizationMember: {
        findFirst: mock(() =>
          Promise.resolve(isMember ? { role: "admin" } : undefined),
        ),
      },
    },
    update: mock().mockReturnValue({
      set: mock().mockReturnValue({
        where: mock(() => Promise.resolve()),
      }),
    }),
  };
}

describe("internalProcedure authentication", () => {
  beforeEach(() => {
    sendFormResponseEmailMock.mockClear();
    onResponseMock.mockClear();
  });

  describe("email.sendFormResponse", () => {
    it("rejects a request without a signature", async () => {
      const caller = emailRouter.createCaller(
        buildContext({ db: createEmailDbMock(), rawBody }),
      );

      await expect(
        caller.sendFormResponse({ responseId: "conv_1" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(sendFormResponseEmailMock).not.toHaveBeenCalled();
    });

    it("rejects an invalid signature", async () => {
      const signature = await sign("some other body");
      const caller = emailRouter.createCaller(
        buildContext({ db: createEmailDbMock(), rawBody, signature }),
      );

      await expect(
        caller.sendFormResponse({ responseId: "conv_1" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(sendFormResponseEmailMock).not.toHaveBeenCalled();
    });

    it("rejects a valid signature over a modified body", async () => {
      const signature = await sign(rawBody);
      const caller = emailRouter.createCaller(
        buildContext({
          db: createEmailDbMock(),
          rawBody: `${rawBody} `,
          signature,
        }),
      );

      await expect(
        caller.sendFormResponse({ responseId: "conv_1" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(sendFormResponseEmailMock).not.toHaveBeenCalled();
    });

    it("rejects a request when the raw body is unavailable", async () => {
      const signature = await sign(rawBody);
      const caller = emailRouter.createCaller(
        buildContext({ db: createEmailDbMock(), signature }),
      );

      await expect(
        caller.sendFormResponse({ responseId: "conv_1" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(sendFormResponseEmailMock).not.toHaveBeenCalled();
    });

    it("rejects an unfinished conversation", async () => {
      const signature = await sign(rawBody);
      const caller = emailRouter.createCaller(
        buildContext({
          db: createEmailDbMock({
            ...finishedConversation,
            finishedAt: null,
            formName: "Contact form",
            formOwnerId: "user_creator",
            organizationId: "org_1",
          }),
          rawBody,
          signature,
        }),
      );

      await expect(
        caller.sendFormResponse({ responseId: "conv_1" }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(sendFormResponseEmailMock).not.toHaveBeenCalled();
    });

    it("sends the email to the form creator from the stored conversation", async () => {
      const signature = await sign(rawBody);
      const caller = emailRouter.createCaller(
        buildContext({ db: createEmailDbMock(), rawBody, signature }),
      );

      await caller.sendFormResponse({ responseId: "conv_1" });

      expect(sendFormResponseEmailMock).toHaveBeenCalledWith({
        to: "creator@example.com",
        formName: "Contact form",
        responseId: "conv_1",
        currentFieldResponses: [{ fieldName: "Name", fieldValue: "Ada" }],
        transcript: [
          { role: "user", content: "Hello" },
          { role: "assistant", content: "Hi there" },
        ],
        metadata: { ipAddress: "203.0.113.10" },
        responseLink: "http://localhost:3000/forms/form_1/conversations/conv_1",
      });
    });

    it("sends the email to a current owner once the creator left", async () => {
      const signature = await sign(rawBody);
      const db = createEmailDbMock(undefined, [
        { userId: "user_member", role: "member", email: "member@example.com" },
        { userId: "user_owner", role: "owner", email: "owner@example.com" },
      ]);
      const caller = emailRouter.createCaller(
        buildContext({ db, rawBody, signature }),
      );

      await caller.sendFormResponse({ responseId: "conv_1" });

      expect(sendFormResponseEmailMock).toHaveBeenCalledTimes(1);
      expect(sendFormResponseEmailMock).toHaveBeenCalledWith(
        expect.objectContaining({ to: "owner@example.com" }),
      );
    });

    it("sends nothing when the organization has nobody to tell", async () => {
      const signature = await sign(rawBody);
      const caller = emailRouter.createCaller(
        buildContext({
          db: createEmailDbMock(undefined, []),
          rawBody,
          signature,
        }),
      );

      await caller.sendFormResponse({ responseId: "conv_1" });

      expect(sendFormResponseEmailMock).not.toHaveBeenCalled();
    });

    it("skips owner preview conversations", async () => {
      const signature = await sign(rawBody);
      const caller = emailRouter.createCaller(
        buildContext({
          db: createEmailDbMock({
            ...finishedConversation,
            metaData: { isOwnerPreview: true },
            formName: "Contact form",
            formOwnerId: "user_creator",
            organizationId: "org_1",
          }),
          rawBody,
          signature,
        }),
      );

      await caller.sendFormResponse({ responseId: "conv_1" });

      expect(sendFormResponseEmailMock).not.toHaveBeenCalled();
    });
  });

  describe("integration.sync", () => {
    it("rejects a request without a signature", async () => {
      const db = createIntegrationDbMock();
      const caller = integrationRouter.createCaller(
        buildContext({ db, rawBody }),
      );

      await expect(caller.sync({ responseId: "conv_1" })).rejects.toMatchObject(
        { code: "UNAUTHORIZED" },
      );
      expect(db.query.conversation.findFirst).not.toHaveBeenCalled();
    });

    it("rejects an invalid signature", async () => {
      const db = createIntegrationDbMock();
      const signature = await sign("some other body");
      const caller = integrationRouter.createCaller(
        buildContext({ db, rawBody, signature }),
      );

      await expect(caller.sync({ responseId: "conv_1" })).rejects.toMatchObject(
        { code: "UNAUTHORIZED" },
      );
      expect(db.query.conversation.findFirst).not.toHaveBeenCalled();
    });

    it("rejects a valid signature over a modified body", async () => {
      const db = createIntegrationDbMock();
      const signature = await sign(rawBody);
      const caller = integrationRouter.createCaller(
        buildContext({ db, rawBody: `${rawBody} `, signature }),
      );

      await expect(caller.sync({ responseId: "conv_1" })).rejects.toMatchObject(
        { code: "UNAUTHORIZED" },
      );
      expect(db.query.conversation.findFirst).not.toHaveBeenCalled();
    });

    it("rejects an unfinished conversation", async () => {
      const db = createIntegrationDbMock({
        conversation: { ...finishedConversation, finishedAt: null },
      });
      const signature = await sign(rawBody);
      const caller = integrationRouter.createCaller(
        buildContext({ db, rawBody, signature }),
      );

      await expect(caller.sync({ responseId: "conv_1" })).rejects.toMatchObject(
        { code: "BAD_REQUEST" },
      );
      expect(db.query.formIntegration.findMany).not.toHaveBeenCalled();
    });

    it("syncs using the conversation stored on the server", async () => {
      const encryptedAccessToken = await encrypt(
        "google-access-token",
        encryptionKey,
      );
      const db = createIntegrationDbMock({
        conversation: {
          ...finishedConversation,
          metaData: { channel: { sender: "telegram" } },
        },
        formIntegrations: [
          {
            id: "form_integration_1",
            config: { spreadsheetId: "sheet_1" },
            integration: {
              provider: "google_sheets",
              userId: "user_1",
              encryptedAccessToken,
              encryptedRefreshToken: null,
            },
          },
        ],
      });
      const signature = await sign(rawBody);
      const caller = integrationRouter.createCaller(
        buildContext({ db, rawBody, signature }),
      );

      const result = await caller.sync({ responseId: "conv_1" });

      expect(result).toEqual({ success: true, processed: 1 });
      expect(onResponseMock).toHaveBeenCalledWith(
        {
          Name: "Ada",
          meta_channel: { sender: "telegram" },
          id: "conv_1",
          createdAt: "2026-01-01T09:55:00.000Z",
        },
        { spreadsheetId: "sheet_1" },
        { accessToken: "google-access-token", refreshToken: undefined },
        { formId: "form_1", formName: "Contact form" },
      );
    });

    it("skips a connection whose owner is not in the form's organization", async () => {
      const db = createIntegrationDbMock({
        isMember: false,
        formIntegrations: [
          {
            id: "form_integration_1",
            config: { spreadsheetId: "sheet_1" },
            integration: { provider: "google_sheets", userId: "outsider" },
          },
        ],
      });
      const signature = await sign(rawBody);
      const caller = integrationRouter.createCaller(
        buildContext({ db, rawBody, signature }),
      );

      const result = await caller.sync({ responseId: "conv_1" });

      expect(result).toEqual({ success: true, processed: 0 });
      expect(onResponseMock).not.toHaveBeenCalled();
    });
  });
});
