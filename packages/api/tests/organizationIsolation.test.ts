import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import { db, eq } from "@convoform/db";
import { isLocalDatabaseUrl } from "@convoform/db/src/localDatabase";
import * as schema from "@convoform/db/src/schema";
import { ZodError } from "zod/v4";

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

/** In every text of organization A. It must never reach organization B. */
const PRIVATE = "ORG_A_PRIVATE_TEXT";
const unique = crypto.randomUUID();
const orgA = `org_a_${unique}`;
const orgB = `org_b_${unique}`;
const ids = {
  form: `form_${unique}`,
  field: `field_${unique}`,
  design: `design_${unique}`,
  conversation: `conv_${unique}`,
  file: `file_${unique}`,
  endpoint: `endpoint_${unique}`,
  connection: `connection_${unique}`,
  credential: `credential_${unique}`,
};

/**
 * Procedures whose input this test does not build, so only their role check is
 * covered. Adding a procedure fails the test until it is covered or listed.
 */
const NOT_COVERED = [
  // They take no id from the caller and work on the caller's own organization.
  "aiFormGeneration.createFormFromFields",
  "aiFormGeneration.generateFieldsProtected",
  "aiFormGeneration.generateMetadata",
  "aiProvider.create",
  "form.create",
  "google.getGoogleForm",
  "google.getGoogleForms",
  "integration.callback",
  "spreadsheet.createFromExcel",
  "spreadsheet.createFromGoogleSheet",
  "spreadsheet.previewExcel",
  "spreadsheet.previewGoogleSheet",
  // Need a whole form or field as input.
  "form.updateForm",
  "form.updateLabelSettings",
  "form.updateTranslations",
  "formDesign.create",
  "formDesign.patch",
  "formField.createFormField",
  "formField.updateFormField",
  // For respondents, guarded by a conversation token.
  "aiFormGeneration.generateFields",
  "fileUpload.uploadFile",
  "photo.completeUpload",
  "photo.createUpload",
  "video.completeUpload",
  "video.createUpload",
];

/** Input that only fits one procedure, added to the shared input below. */
const EXTRA_INPUT: Record<string, object> = {
  "aiProvider.replace": { secret: "sk-test-1234567890" },
  "aiProvider.setUseCaseModel": { useCase: "chat", model: "gpt-6-luna" },
  "aiProvider.test": { provider: undefined },
  "channelConnection.create": { channelConfig: { botToken: "123:abc" } },
  "conversation.questionAnswers": { questionId: ids.field },
  "form.translateWithAI": { mode: "all" },
  "metrics.getDashboard": { range: 30 },
};

/** Anyone may open a published form, so these return its public content. */
const PUBLIC_FORM_CONTENT = [
  "form.getOneWithFields",
  "form.getPublicStatus",
  "formDesign.getAll",
  "formDesign.getOne",
];

const procedures = Object.keys(appRouter._def.procedures).filter(
  (path) => !PUBLIC_FORM_CONTENT.includes(path),
);

function callAsOrganizationB(path: string, input: unknown) {
  const caller = createCaller(appRouter)({
    db,
    auth: {
      userId: `user_b_${unique}`,
      orgId: orgB,
      orgRole: "owner",
      session: { id: `session_b_${unique}` },
    },
    user: { id: `user_b_${unique}`, email: "b@example.com", name: "B" },
    headers: new Headers(),
  } as never) as unknown as Record<
    string,
    Record<string, (input: unknown) => Promise<unknown>>
  >;
  const [router, procedure] = path.split(".") as [string, string];
  // biome-ignore lint/style/noNonNullAssertion: paths come from the router
  return caller[router]![procedure]!(input);
}

/** Every row that belongs to organization A, or points at its form. */
async function readOrganizationA() {
  const {
    aiProviderCredential,
    channelConnection,
    conversation,
    fileUpload,
    form,
    formDesign,
    formField,
    formIntegration,
    formVersion,
    webhookDelivery,
    webhookEndpoint,
  } = schema;
  return JSON.stringify(
    await Promise.all([
      db.select().from(form).where(eq(form.organizationId, orgA)),
      ...[
        channelConnection,
        conversation,
        fileUpload,
        formDesign,
        formField,
        formIntegration,
        formVersion,
        webhookEndpoint,
      ].map((table) =>
        db.select().from(table).where(eq(table.formId, ids.form)),
      ),
      db
        .select()
        .from(webhookDelivery)
        .where(eq(webhookDelivery.organizationId, orgA)),
      db
        .select()
        .from(aiProviderCredential)
        .where(eq(aiProviderCredential.organizationId, orgA)),
    ]),
  );
}

// Writes real rows, so it only runs against a local database.
describe.skipIf(!isLocalDatabaseUrl(process.env.DATABASE_URL))(
  "organization isolation",
  () => {
    const originalFetch = globalThis.fetch;

    beforeAll(async () => {
      globalThis.fetch = mock(async () => {
        throw new Error("No network in this test");
      }) as never;

      await db.insert(schema.form).values({
        id: ids.form,
        name: PRIVATE,
        overview: PRIVATE,
        welcomeScreenTitle: PRIVATE,
        welcomeScreenMessage: PRIVATE,
        welcomeScreenCTALabel: PRIVATE,
        userId: "user_a",
        organizationId: orgA,
        formFieldsOrders: [ids.field],
      });
      await db.insert(schema.formField).values({
        id: ids.field,
        formId: ids.form,
        fieldName: PRIVATE,
        fieldDescription: PRIVATE,
        fieldConfiguration: { inputType: "text", inputConfiguration: {} },
      });
      await db.insert(schema.formDesign).values({
        id: ids.design,
        formId: ids.form,
        organizationId: orgA,
        screenType: "landing-screen",
      });
      await db.insert(schema.conversation).values({
        id: ids.conversation,
        name: PRIVATE,
        formId: ids.form,
        organizationId: orgA,
        formOverview: PRIVATE,
        transcript: [{ role: "user", content: PRIVATE }],
        formFieldResponses: [
          {
            id: ids.field,
            fieldName: PRIVATE,
            fieldDescription: PRIVATE,
            fieldValue: PRIVATE,
            fieldConfiguration: { inputType: "text", inputConfiguration: {} },
          },
        ],
        finishedAt: new Date(),
      });
      await db.insert(schema.fileUpload).values({
        id: ids.file,
        originalName: PRIVATE,
        storedName: PRIVATE,
        storedPath: `uploads/${PRIVATE}`,
        mimeType: "application/pdf",
        fileSize: 1,
        organizationId: orgA,
        formId: ids.form,
        conversationId: ids.conversation,
      });
      await db.insert(schema.webhookEndpoint).values({
        id: ids.endpoint,
        formId: ids.form,
        organizationId: orgA,
        url: `https://example.com/${PRIVATE}`,
        encryptedSecret: PRIVATE,
      });
      await db.insert(schema.aiProviderCredential).values({
        id: ids.credential,
        organizationId: orgA,
        provider: "openai",
        label: PRIVATE,
        encryptedSecret: PRIVATE,
        iv: PRIVATE,
        wrappedDataKey: PRIVATE,
        keyVersion: 1,
        last4: "1234",
        createdBy: "user_a",
      });
      await db.insert(schema.channelConnection).values({
        id: ids.connection,
        formId: ids.form,
        organizationId: orgA,
        channelType: "telegram",
        channelIdentifier: `${PRIVATE}_${unique}`,
        channelConfig: { botToken: PRIVATE },
      });
    });

    afterAll(async () => {
      globalThis.fetch = originalFetch;
      const { channelConnection, conversation, fileUpload, form } = schema;
      await db
        .delete(channelConnection)
        .where(eq(channelConnection.id, ids.connection));
      await db
        .delete(schema.aiProviderCredential)
        .where(eq(schema.aiProviderCredential.id, ids.credential));
      await db.delete(fileUpload).where(eq(fileUpload.id, ids.file));
      await db
        .delete(conversation)
        .where(eq(conversation.id, ids.conversation));
      // The form's fields, designs and webhooks are deleted with it.
      await db.delete(form).where(eq(form.id, ids.form));
      for (const organizationId of [orgA, orgB]) {
        await db
          .delete(schema.auditLog)
          .where(eq(schema.auditLog.organizationId, organizationId));
      }
    });

    it("never shows or changes another organization's data", async () => {
      const before = await readOrganizationA();
      const reached = new Set<string>();

      for (const path of procedures) {
        for (const id of Object.values(ids)) {
          const input = {
            id,
            formId: ids.form,
            fieldId: ids.field,
            conversationId: ids.conversation,
            fileId: id,
            endpointId: id,
            formIds: [ids.form],
            organizationId: orgA,
            credentialId: id,
            name: "Changed",
            provider: "google_sheets",
            url: "https://93.184.216.34/hook",
            enabled: false,
            isPublished: false,
            isOrganizationDeleted: false,
            showOrganizationName: true,
            organizationName: "Changed",
            showOrganizationLogo: true,
            organizationLogoUrl: "https://example.com/logo.png",
            showCustomEndScreenMessage: true,
            customEndScreenMessage: "Changed",
            answerCheckProvider: "llm",
            enabledLanguages: ["hi"],
            defaultLanguage: "en",
            mode: "missing",
            language: "hi",
            channelType: "telegram",
            botToken: "123:abc",
            range: "all",
            timeZone: "UTC",
            take: 50,
            page: 1,
            pageSize: 20,
            fieldName: "Changed",
            ...EXTRA_INPUT[path],
          };

          const result = await callAsOrganizationB(path, input).then(
            (value) => ({ value, isInvalidInput: false }),
            (error) => ({
              value: String(error?.message),
              isInvalidInput: error?.cause instanceof ZodError,
            }),
          );

          if (!result.isInvalidInput) reached.add(path);
          const text = JSON.stringify(result.value) ?? "";
          expect({ path, leaks: text.includes(PRIVATE) }).toEqual({
            path,
            leaks: false,
          });
        }
      }

      expect(await readOrganizationA()).toBe(before);
      // A procedure that never got past its input check proves nothing.
      expect(procedures.filter((path) => !reached.has(path)).sort()).toEqual(
        [...NOT_COVERED].sort(),
      );
    }, 30_000);
  },
);
