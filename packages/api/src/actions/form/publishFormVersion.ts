import type { analytics } from "@convoform/analytics";
import { eq } from "@convoform/db";
import { form, formVersion } from "@convoform/db/src/schema";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { TRPCError } from "@trpc/server";
import { formNotFoundError, formOrgWhere } from "../../lib/formAccess";
import type { TRPCContext } from "../../trpc";

type Analytics = typeof analytics;

type Context = Pick<TRPCContext, "db"> & {
  userId: string;
  orgId: string;
  analytics?: Analytics;
};

type PublishedVersion = {
  id: string;
  formId: string;
  versionNumber: number;
  publishedAt: Date;
  publishedBy: string;
};

const MAX_PUBLISH_ATTEMPTS = 5;

/**
 * Publish the current draft as the next immutable version.
 *
 * The unique `(formId, versionNumber)` index is the concurrency guard: two
 * admins may read the same `max(versionNumber)`, but only one insert wins. The
 * loser retries the whole transaction and gets the next number.
 */
export async function publishFormVersion(
  ctx: Context,
  formId: string,
): Promise<PublishedVersion> {
  let lastConflict: unknown;

  for (let attempt = 1; attempt <= MAX_PUBLISH_ATTEMPTS; attempt++) {
    try {
      const result = await ctx.db.transaction(async (tx) => {
        const formWithFields = await tx.query.form.findFirst({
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
        const snapshot = buildFormVersionSnapshot(
          formRow,
          formFields,
          formDesigns ?? [],
        );
        const snapshotHash = hashFormVersionSnapshot(snapshot);

        const latestVersion = await tx.query.formVersion.findFirst({
          where: eq(formVersion.formId, formId),
          orderBy: (table, { desc }) => [desc(table.versionNumber)],
          columns: {
            versionNumber: true,
            snapshotHash: true,
            snapshot: true,
          },
        });

        const latestVersionHash = latestVersion?.snapshot
          ? hashFormVersionSnapshot(latestVersion.snapshot)
          : latestVersion?.snapshotHash;

        if (latestVersionHash === snapshotHash) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "No unpublished changes to publish.",
          });
        }

        const [version] = await tx
          .insert(formVersion)
          .values({
            formId,
            versionNumber: (latestVersion?.versionNumber ?? 0) + 1,
            publishedBy: ctx.userId,
            snapshot,
            snapshotHash,
          })
          .returning();

        if (!version) {
          throw new Error("Failed to publish form version");
        }

        await tx
          .update(form)
          .set({ publishedAt: version.publishedAt })
          .where(formOrgWhere(ctx, formId));

        return {
          version: {
            id: version.id,
            formId: version.formId,
            versionNumber: version.versionNumber,
            publishedAt: version.publishedAt,
            publishedBy: version.publishedBy,
          },
          organizationId: formRow.organizationId,
        };
      });

      try {
        await ctx.analytics?.track("form:publish", {
          distinctId: ctx.userId,
          properties: {
            formId,
            versionId: result.version.id,
            versionNumber: result.version.versionNumber,
          },
          groups: {
            organization: result.organizationId,
          },
        });
      } catch {
        // Analytics must never turn a successful publish into an error.
      }

      return result.version;
    } catch (error) {
      if (error instanceof TRPCError) {
        throw error;
      }

      if (!isVersionNumberConflict(error)) {
        throw error;
      }

      lastConflict = error;
    }
  }

  throw new TRPCError({
    code: "CONFLICT",
    message: "Another publish is in progress. Please try again in a moment.",
    cause: lastConflict,
  });
}

function isVersionNumberConflict(error: unknown): boolean {
  const candidate = error as {
    code?: string;
    constraint?: string;
    message?: string;
    cause?: { code?: string; constraint?: string; message?: string };
  };

  return (
    candidate?.code === "23505" ||
    candidate?.cause?.code === "23505" ||
    candidate?.constraint === "form_version_number_unique" ||
    candidate?.cause?.constraint === "form_version_number_unique" ||
    /form_version_number_unique/.test(
      `${candidate?.message ?? ""} ${candidate?.cause?.message ?? ""}`,
    )
  );
}
