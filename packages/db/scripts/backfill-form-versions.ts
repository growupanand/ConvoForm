import { and, asc, eq, gt } from "drizzle-orm";

import { db } from "../src/db";
import { form, formVersion } from "../src/schema";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "../src/schema/formVersions/snapshot";

const BATCH_SIZE = 100;

/**
 * Backfill a v1 snapshot for every open form that has no version yet.
 *
 * Idempotent: forms that already have any version are skipped, and the unique
 * (formId, versionNumber) index protects against a concurrent publish.
 *
 * Run from the repo root:
 *   pnpm backfill:form-versions
 *   pnpm backfill:form-versions -- --dry-run
 */
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  let cursor: string | undefined;
  let scanned = 0;
  let created = 0;
  let skipped = 0;

  while (true) {
    const publishedForms = await db.query.form.findMany({
      where: cursor
        ? and(eq(form.isPublished, true), gt(form.id, cursor))
        : eq(form.isPublished, true),
      orderBy: [asc(form.id)],
      limit: BATCH_SIZE,
      with: {
        formFields: true,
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

      const { formFields, formVersions: _versions, ...formRow } = publishedForm;
      const snapshot = buildFormVersionSnapshot(formRow, formFields);

      if (dryRun) {
        console.log(
          `[dry-run] would create v1 for form ${formRow.id} (${formRow.name})`,
        );
        created++;
        continue;
      }

      await db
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
        });

      created++;
    }

    cursor = publishedForms[publishedForms.length - 1]?.id;
    if (!cursor) {
      break;
    }
  }

  console.log(
    dryRun
      ? `Scanned ${scanned} published forms. ${created} would get v1, ${skipped} already versioned.`
      : `Scanned ${scanned} published forms. Created ${created} v1 snapshots, ${skipped} already versioned.`,
  );
}

main().catch((error) => {
  console.error("Failed to backfill form versions");
  console.error(error);
  process.exit(1);
});
