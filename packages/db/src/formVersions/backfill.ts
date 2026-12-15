import { and, asc, eq, gt } from "drizzle-orm";

import type { createDb } from "../db";
import { form, formVersion } from "../schema";
import { hashFormVersionSnapshot } from "../schema/formVersions/hash";
import {
  buildFormDesignSnapshots,
  buildFormVersionSnapshot,
} from "../schema/formVersions/snapshot";

type Database = ReturnType<typeof createDb>["db"];

const BATCH_SIZE = 100;

export type BackfillFormVersionsOptions = {
  dryRun?: boolean;
  /** Called for each form that would receive v1 during a dry run. */
  onWouldCreate?: (form: { id: string; name: string }) => void;
};

export type BackfillFormVersionsResult = {
  scanned: number;
  created: number;
  skipped: number;
};

/**
 * Backfill a v1 snapshot for every open form that has no version yet.
 *
 * Idempotent: forms that already have any version are skipped, and the unique
 * (formId, versionNumber) index protects against a concurrent publish. An
 * insert that loses that race is counted as skipped, not created.
 *
 * `created` only counts rows this run actually inserted. In dry-run mode
 * nothing is inserted, so unaffected forms are reported as skipped too.
 */
export async function backfillFormVersions(
  database: Database,
  options: BackfillFormVersionsOptions = {},
): Promise<BackfillFormVersionsResult> {
  const dryRun = options.dryRun ?? false;
  let cursor: string | undefined;
  let scanned = 0;
  let created = 0;
  let skipped = 0;

  while (true) {
    const publishedForms = await database.query.form.findMany({
      where: cursor
        ? and(eq(form.isPublished, true), gt(form.id, cursor))
        : eq(form.isPublished, true),
      orderBy: [asc(form.id)],
      limit: BATCH_SIZE,
      with: {
        formFields: true,
        formDesigns: {
          orderBy: (design, { asc }) => [asc(design.createdAt)],
        },
        formVersions: {
          columns: { id: true },
          limit: 1,
        },
      },
    });

    if (publishedForms.length === 0) {
      break;
    }

    for (const publishedForm of publishedForms) {
      scanned++;

      if (publishedForm.formVersions.length > 0) {
        skipped++;
        continue;
      }

      const {
        formFields,
        formDesigns,
        formVersions: _versions,
        ...formRow
      } = publishedForm;

      if (dryRun) {
        options.onWouldCreate?.({
          id: formRow.id,
          name: formRow.name,
        });
        skipped++;
        continue;
      }

      const snapshot = buildFormVersionSnapshot(
        formRow,
        formFields,
        formDesigns ?? [],
      );

      const insertedVersions = await database
        .insert(formVersion)
        .values({
          formId: formRow.id,
          versionNumber: 1,
          publishedAt: formRow.publishedAt ?? formRow.createdAt,
          publishedBy: formRow.userId,
          snapshot,
          snapshotHash: hashFormVersionSnapshot(snapshot),
        })
        .onConflictDoNothing({
          target: [formVersion.formId, formVersion.versionNumber],
        })
        .returning({ id: formVersion.id });

      if (insertedVersions.length > 0) {
        created++;
      } else {
        skipped++;
      }
    }

    cursor = publishedForms[publishedForms.length - 1]?.id;
    if (!cursor) {
      break;
    }
  }

  return { scanned, created, skipped };
}

export type BackfillFormVersionDesignsOptions = {
  dryRun?: boolean;
  /** Called for each version that would receive designs during a dry run. */
  onWouldUpdate?: (form: { id: string; name: string }) => void;
};

export type BackfillFormVersionDesignsResult = {
  scanned: number;
  updated: number;
  skipped: number;
};

/**
 * Copy the live `FormDesign` rows into each form's latest published snapshot.
 *
 * Versions published before design was snapshotted must stop reading live rows
 * once their owner edits the draft design again. Only the latest version per
 * form is backfilled — pinned older versions keep the live-row fallback.
 *
 * Idempotent: versions whose snapshot already contains `formDesigns` (even an
 * empty array) are skipped.
 */
export async function backfillFormVersionDesigns(
  database: Database,
  options: BackfillFormVersionDesignsOptions = {},
): Promise<BackfillFormVersionDesignsResult> {
  const dryRun = options.dryRun ?? false;
  let cursor: string | undefined;
  let scanned = 0;
  let updated = 0;
  let skipped = 0;

  while (true) {
    const forms = await database.query.form.findMany({
      where: cursor ? gt(form.id, cursor) : undefined,
      orderBy: [asc(form.id)],
      limit: BATCH_SIZE,
      with: {
        formDesigns: {
          orderBy: (design, { asc }) => [asc(design.createdAt)],
        },
        formVersions: {
          orderBy: (version, { desc }) => [desc(version.versionNumber)],
          limit: 1,
        },
      },
    });

    if (forms.length === 0) {
      break;
    }

    for (const formRow of forms) {
      const latestVersion = formRow.formVersions[0];
      if (!latestVersion) {
        skipped++;
        continue;
      }

      scanned++;

      if (Array.isArray(latestVersion.snapshot.formDesigns)) {
        skipped++;
        continue;
      }

      if (dryRun) {
        options.onWouldUpdate?.({
          id: formRow.id,
          name: formRow.name,
        });
        skipped++;
        continue;
      }

      const snapshot = {
        ...latestVersion.snapshot,
        formDesigns: buildFormDesignSnapshots(formRow.formDesigns ?? []),
      };

      await database
        .update(formVersion)
        .set({
          snapshot,
          snapshotHash: hashFormVersionSnapshot(snapshot),
        })
        .where(eq(formVersion.id, latestVersion.id));

      updated++;
    }

    cursor = forms[forms.length - 1]?.id;
    if (!cursor) {
      break;
    }
  }

  return { scanned, updated, skipped };
}
