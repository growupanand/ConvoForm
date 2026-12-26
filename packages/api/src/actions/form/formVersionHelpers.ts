import type { OrganizationAi } from "@convoform/ai/src/byok/session";
import { eq } from "@convoform/db";
import {
  type Conversation,
  DEFAULT_FORM_TONE,
  type Form,
  type FormField,
  type FormVersionRow,
  form,
  formDesign,
  formVersion,
  restoreDateFields,
} from "@convoform/db/src/schema";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import {
  type FormDesignSnapshot,
  buildFormDesignSnapshots,
  buildFormVersionSnapshot,
  normalizeFormDesignSnapshots,
} from "@convoform/db/src/schema/formVersions/snapshot";
import { findFormWithOrganizationAi } from "../../lib/aiCredentials/organizationAi";
import { formNotFoundError, formOrgWhere } from "../../lib/formAccess";
import type { ActionContext } from "../../types/actionContextType";
import { getOneFormWithFields } from "./getOneFormWithFields";

export type PublishedFormWithFields = Form & {
  formFields: FormField[];
  formVersionId: string | null;
  /** Published design; absent only on legacy versions before the backfill. */
  formDesigns?: FormDesignSnapshot[];
};

export async function getLatestFormVersion(
  formId: string,
  ctx: ActionContext,
): Promise<FormVersionRow | undefined> {
  return await ctx.db.query.formVersion.findFirst({
    where: eq(formVersion.formId, formId),
    orderBy: (table, { desc: descending }) => [descending(table.versionNumber)],
  });
}

export async function getFormVersionById(
  versionId: string,
  ctx: ActionContext,
): Promise<FormVersionRow | undefined> {
  return await ctx.db.query.formVersion.findFirst({
    where: eq(formVersion.id, versionId),
  });
}

/**
 * Turn a stored version into the form-with-fields shape the application
 * already expects. The live form row supplies open/closed and timestamps; all
 * content comes from the snapshot.
 */
export function materializeFormVersion(
  formRow: Form,
  version: Pick<FormVersionRow, "id" | "snapshot">,
): PublishedFormWithFields {
  const formWithoutDraftSettings = (() => {
    const { defaultLanguage, enabledLanguages, translations, tone, ...rest } =
      formRow;
    void defaultLanguage;
    void enabledLanguages;
    void translations;
    void tone;
    return rest;
  })();

  // A version that predates tone or language support must never inherit the
  // draft's settings. Defaults sit between the live row and the snapshot.
  const materializedForm = Object.assign(
    {
      ...formWithoutDraftSettings,
      tone: DEFAULT_FORM_TONE,
      defaultLanguage: "en" as const,
      enabledLanguages: [] as Form["enabledLanguages"],
      translations: {} as Form["translations"],
    },
    version.snapshot.form,
  );

  return {
    ...materializedForm,
    formFieldsOrders: version.snapshot.formFields.map((field) => field.id),
    formFields: version.snapshot.formFields.map((field) => ({
      ...field,
      createdAt: new Date(field.createdAt),
      updatedAt: new Date(field.updatedAt),
      fieldConfiguration: restoreDateFields(field.fieldConfiguration),
    })),
    formDesigns: version.snapshot.formDesigns
      ? normalizeFormDesignSnapshots(version.snapshot.formDesigns)
      : undefined,
    formVersionId: version.id,
  };
}

async function getLiveFormDesignSnapshots(
  formId: string,
  ctx: ActionContext,
): Promise<FormDesignSnapshot[]> {
  const rows = await ctx.db.query.formDesign.findMany({
    where: eq(formDesign.formId, formId),
    orderBy: (design, { asc }) => [asc(design.createdAt)],
  });

  return buildFormDesignSnapshots(rows);
}

/**
 * Public read: only an open form is served, and only from its latest published
 * version. A form without any version falls back to its live rows so the
 * deploy-before-migration window keeps working.
 */
export async function getPublishedFormWithFields(
  formId: string,
  ctx: ActionContext,
): Promise<PublishedFormWithFields | undefined> {
  const formRow = await ctx.db.query.form.findFirst({
    where: eq(form.id, formId),
  });

  return formRow && (await resolvePublishedForm(formRow, ctx));
}

export type FormWithOrganizationAi = {
  form: PublishedFormWithFields;
  /** Encrypted AI keys of the form's organization. Never send to a client. */
  organizationAi: OrganizationAi | null;
};

/** `getPublishedFormWithFields` plus the owner's AI keys, in one query. */
export async function getPublishedFormWithOrganizationAi(
  formId: string,
  ctx: ActionContext,
): Promise<FormWithOrganizationAi | undefined> {
  const result = await findFormRowWithOrganizationAi(formId, ctx);
  const publishedForm =
    result && (await resolvePublishedForm(result.form, ctx));

  return (
    publishedForm && {
      form: publishedForm,
      organizationAi: result.organizationAi,
    }
  );
}

function findFormRowWithOrganizationAi(formId: string, ctx: ActionContext) {
  return findFormWithOrganizationAi((aiRelations) =>
    ctx.db.query.form.findFirst({
      where: eq(form.id, formId),
      with: aiRelations,
    }),
  );
}

async function resolvePublishedForm(
  formRow: Form,
  ctx: ActionContext,
): Promise<PublishedFormWithFields | undefined> {
  const formId = formRow.id;
  if (!formRow.isPublished) {
    return undefined;
  }

  const latestVersion = await getLatestFormVersion(formId, ctx);
  if (latestVersion) {
    const publishedForm = materializeFormVersion(formRow, latestVersion);
    // Versions published before design was snapshotted fall back to the live
    // rows, matching what respondents saw before this shipped.
    if (!publishedForm.formDesigns) {
      return {
        ...publishedForm,
        formDesigns: await getLiveFormDesignSnapshots(formId, ctx),
      };
    }
    return publishedForm;
  }

  const liveForm = await getOneFormWithFields(formId, ctx);
  if (!liveForm) {
    return undefined;
  }

  return {
    ...liveForm,
    formVersionId: null,
    formDesigns: await getLiveFormDesignSnapshots(formId, ctx),
  };
}

/**
 * Read the form a conversation should keep using.
 *
 * - A pinned version always wins, even if the form is now closed.
 * - Owner-preview conversations keep reading the draft.
 * - Pre-versioning conversations fall back to the latest published version,
 *   then the live rows for forms that still have no version.
 */
export async function getFormForConversation(
  conversation: Pick<Conversation, "formId" | "formVersionId" | "metaData">,
  ctx: ActionContext,
): Promise<PublishedFormWithFields | undefined> {
  const formRow = await ctx.db.query.form.findFirst({
    where: eq(form.id, conversation.formId),
  });

  return formRow && (await resolveConversationForm(formRow, conversation, ctx));
}

/** `getFormForConversation` plus the owner's AI keys, in one query. */
export async function getFormForConversationWithOrganizationAi(
  conversation: Pick<Conversation, "formId" | "formVersionId" | "metaData">,
  ctx: ActionContext,
): Promise<FormWithOrganizationAi | undefined> {
  const result = await findFormRowWithOrganizationAi(conversation.formId, ctx);
  const conversationForm =
    result && (await resolveConversationForm(result.form, conversation, ctx));

  return (
    conversationForm && {
      form: conversationForm,
      organizationAi: result.organizationAi,
    }
  );
}

async function resolveConversationForm(
  formRow: Form,
  conversation: Pick<Conversation, "formId" | "formVersionId" | "metaData">,
  ctx: ActionContext,
): Promise<PublishedFormWithFields | undefined> {
  if (conversation.formVersionId) {
    const version = await getFormVersionById(conversation.formVersionId, ctx);
    if (version) {
      const pinnedForm = materializeFormVersion(formRow, version);
      // Older pinned versions predate design snapshots and keep the live-row
      // fallback, exactly like legacy latest versions.
      if (!pinnedForm.formDesigns) {
        return {
          ...pinnedForm,
          formDesigns: await getLiveFormDesignSnapshots(
            conversation.formId,
            ctx,
          ),
        };
      }
      return pinnedForm;
    }
  }

  if (conversation.metaData?.isOwnerPreview) {
    const draftForm = await getOneFormWithFields(conversation.formId, ctx);
    return draftForm
      ? {
          ...draftForm,
          formDesigns: await getLiveFormDesignSnapshots(
            conversation.formId,
            ctx,
          ),
          formVersionId: null,
        }
      : undefined;
  }

  const latestVersion = await getLatestFormVersion(conversation.formId, ctx);
  if (latestVersion) {
    const publishedForm = materializeFormVersion(formRow, latestVersion);
    if (!publishedForm.formDesigns) {
      return {
        ...publishedForm,
        formDesigns: await getLiveFormDesignSnapshots(conversation.formId, ctx),
      };
    }
    return publishedForm;
  }

  const liveForm = await getOneFormWithFields(conversation.formId, ctx);
  return liveForm
    ? {
        ...liveForm,
        formDesigns: await getLiveFormDesignSnapshots(conversation.formId, ctx),
        formVersionId: null,
      }
    : undefined;
}

export type FormPublishState = {
  hasUnpublishedChanges: boolean;
  latestVersion: {
    id: string;
    versionNumber: number;
    publishedAt: Date;
    publishedBy: string;
  } | null;
};

/**
 * Compare the current draft hash with the latest published version. Timestamps
 * are intentionally excluded from the snapshot, so "edit then revert" reads as
 * clean.
 */
export async function getFormPublishState(
  ctx: ActionContext & { orgId: string },
  formId: string,
): Promise<FormPublishState> {
  const formWithFields = await ctx.db.query.form.findFirst({
    where: formOrgWhere(ctx, formId),
    with: {
      formFields: true,
      formDesigns: {
        orderBy: (design, { asc }) => [asc(design.createdAt)],
      },
    },
  });

  if (!formWithFields) {
    throw formNotFoundError();
  }

  const { formFields, formDesigns, ...formRow } = formWithFields;
  const draftSnapshot = buildFormVersionSnapshot(
    formRow,
    formFields,
    formDesigns ?? [],
  );
  const draftHash = hashFormVersionSnapshot(draftSnapshot);
  const latestVersion = await ctx.db.query.formVersion.findFirst({
    where: eq(formVersion.formId, formId),
    orderBy: (table, { desc }) => [desc(table.versionNumber)],
    columns: {
      id: true,
      versionNumber: true,
      publishedAt: true,
      publishedBy: true,
      snapshotHash: true,
      snapshot: true,
    },
  });

  const latestVersionHash = latestVersion?.snapshot
    ? hashFormVersionSnapshot(latestVersion.snapshot)
    : latestVersion?.snapshotHash;

  return {
    hasUnpublishedChanges: latestVersionHash !== draftHash,
    latestVersion: latestVersion
      ? {
          id: latestVersion.id,
          versionNumber: latestVersion.versionNumber,
          publishedAt: latestVersion.publishedAt,
          publishedBy: latestVersion.publishedBy,
        }
      : null,
  };
}
