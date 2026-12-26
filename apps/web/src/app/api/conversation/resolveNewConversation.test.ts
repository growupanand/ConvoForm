import { describe, expect, it, mock } from "bun:test";
import { DEFAULT_FORM_LABEL_SETTINGS } from "@convoform/db/src/schema/forms/labelSettings";
import {
  type NewConversationResolutionDeps,
  resolveNewConversation,
} from "./resolveNewConversation";

const formField = {
  id: "field_1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  fieldName: "Name",
  fieldDescription: "Your name",
  fieldConfiguration: { inputType: "text" as const, inputConfiguration: {} },
  formId: "form_1",
};

const formWithFields = {
  id: "form_1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  name: "Contact form",
  overview: "Tell us about yourself",
  welcomeScreenTitle: "Welcome",
  welcomeScreenMessage: "Fill this in",
  welcomeScreenCTALabel: "Start",
  isPublished: true,
  publishedAt: new Date("2026-01-01T00:00:00.000Z"),
  userId: "owner_user",
  organizationId: "org_1",
  isAIGenerated: false,
  showOrganizationName: false,
  organizationName: null,
  showOrganizationLogo: false,
  organizationLogoUrl: null,
  showCustomEndScreenMessage: false,
  customEndScreenMessage: null,
  formFieldsOrders: ["field_1"],
  endScreenCTAUrl: null,
  endScreenCTALabel: null,
  googleFormId: null,
  answerCheckProvider: "none" as const,
  labelSettings: DEFAULT_FORM_LABEL_SETTINGS,
  hiddenFields: [] as string[],
  tone: {},
  defaultLanguage: "en" as const,
  enabledLanguages: [] as string[],
  translations: {},
  formDesigns: [],
  formVersionId: "form_version_1",
  formFields: [formField],
};

function createDeps({ isMember = true }: { isMember?: boolean } = {}) {
  const isFormOrganizationMember = mock(async () => isMember);
  const getOneFormWithFields = mock(async () => formWithFields);
  const getPublishedFormWithFields = mock(async () => formWithFields);
  const deps: NewConversationResolutionDeps = {
    isFormOrganizationMember: isFormOrganizationMember as never,
    getOneFormWithFields: getOneFormWithFields as never,
    getPublishedFormWithFields: getPublishedFormWithFields as never,
  };

  return {
    deps,
    isFormOrganizationMember,
    getOneFormWithFields,
    getPublishedFormWithFields,
  };
}

async function resolveNewConversationRequest(
  previewDraft: boolean | undefined,
  deps: NewConversationResolutionDeps,
  options: { userId?: string | null } = {},
) {
  const userId = "userId" in options ? options.userId : "user_1";

  return await resolveNewConversation(
    {
      formId: "form_1",
      organizationId: "org_1",
      ...(previewDraft === undefined ? {} : { previewDraft }),
      ...(userId === undefined ? {} : { userId }),
    },
    { db: {} } as never,
    deps,
  );
}

describe("resolveNewConversation", () => {
  it("stores the employee flag only for employees", async () => {
    const input = { formId: "form_1", organizationId: "org_1" };
    const { deps } = createDeps();
    const resolve = (isUserEmployee: boolean) =>
      resolveNewConversation(
        { ...input, isUserEmployee },
        { db: {} as never },
        deps,
      );

    expect((await resolve(true)).metaData.isUserEmployee).toBe(true);
    expect((await resolve(false)).metaData).not.toHaveProperty(
      "isUserEmployee",
    );
  });

  it("does not mark a public submission from an org member as an owner preview when previewDraft is omitted", async () => {
    const { deps, getOneFormWithFields, getPublishedFormWithFields } =
      createDeps({ isMember: true });

    const result = await resolveNewConversationRequest(undefined, deps);

    expect(result.metaData.isOwnerPreview).toBe(false);
    expect(result.isOwnerPreview).toBe(false);
    expect(getPublishedFormWithFields).toHaveBeenCalledTimes(1);
    expect(getOneFormWithFields).not.toHaveBeenCalled();
  });

  it("does not mark a public submission from an org member as an owner preview when previewDraft is false", async () => {
    const { deps, getOneFormWithFields, getPublishedFormWithFields } =
      createDeps({ isMember: true });

    const result = await resolveNewConversationRequest(false, deps);

    expect(result.metaData.isOwnerPreview).toBe(false);
    expect(result.isOwnerPreview).toBe(false);
    expect(getPublishedFormWithFields).toHaveBeenCalledTimes(1);
    expect(getOneFormWithFields).not.toHaveBeenCalled();
  });

  it("marks an explicit draft preview from an org member as an owner preview", async () => {
    const { deps, getOneFormWithFields, getPublishedFormWithFields } =
      createDeps({ isMember: true });

    const result = await resolveNewConversationRequest(true, deps);

    expect(result.metaData.isOwnerPreview).toBe(true);
    expect(result.isOwnerPreview).toBe(true);
    expect(getOneFormWithFields).toHaveBeenCalledTimes(1);
    expect(getPublishedFormWithFields).not.toHaveBeenCalled();
  });

  it("does not mark a public submission from a non-member as an owner preview", async () => {
    const { deps, getOneFormWithFields, getPublishedFormWithFields } =
      createDeps({ isMember: false });

    const result = await resolveNewConversationRequest(false, deps);

    expect(result.metaData.isOwnerPreview).toBe(false);
    expect(result.isOwnerPreview).toBe(false);
    expect(getPublishedFormWithFields).toHaveBeenCalledTimes(1);
    expect(getOneFormWithFields).not.toHaveBeenCalled();
  });

  it("does not mark a draft preview request from a non-member as an owner preview", async () => {
    const { deps, getOneFormWithFields, getPublishedFormWithFields } =
      createDeps({ isMember: false });

    const result = await resolveNewConversationRequest(true, deps);

    expect(result.metaData.isOwnerPreview).toBe(false);
    expect(result.isOwnerPreview).toBe(false);
    expect(getPublishedFormWithFields).toHaveBeenCalledTimes(1);
    expect(getOneFormWithFields).not.toHaveBeenCalled();
  });

  it("does not mark an anonymous public submission as an owner preview", async () => {
    const {
      deps,
      isFormOrganizationMember,
      getOneFormWithFields,
      getPublishedFormWithFields,
    } = createDeps({ isMember: false });

    const result = await resolveNewConversationRequest(undefined, deps, {
      userId: undefined,
    });

    expect(result.metaData.isOwnerPreview).toBe(false);
    expect(result.isOwnerPreview).toBe(false);
    expect(isFormOrganizationMember.mock.calls[0]?.[1]).toBeUndefined();
    expect(getPublishedFormWithFields).toHaveBeenCalledTimes(1);
    expect(getOneFormWithFields).not.toHaveBeenCalled();
  });
});
