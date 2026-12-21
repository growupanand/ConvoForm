import { db } from "../src/db";
import { backfillFormVersionDesigns } from "../src/formVersions/backfill";

/**
 * One-time backfill after adding the `FormDesign.theme` column: copy the live
 * `FormDesign` rows into each form's latest `FormVersion` snapshot and
 * recompute its hash. Idempotent. Run from the repo root:
 *
 *   bun run backfill:form-designs
 *   bun run backfill:form-designs -- --dry-run
 */
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const result = await backfillFormVersionDesigns(db, {
    dryRun,
    onWouldUpdate: ({ id, name }) => {
      console.log(`[dry-run] would backfill design for form ${id} (${name})`);
    },
  });

  if (dryRun) {
    console.log(
      `Scanned ${result.scanned} latest versions. Dry run: 0 updated, ${result.skipped} skipped.`,
    );
    return;
  }

  console.log(
    `Scanned ${result.scanned} latest versions. Updated ${result.updated} snapshots, ${result.skipped} skipped.`,
  );
}

main().catch((error) => {
  console.error("Failed to backfill form version designs");
  console.error(error);
  process.exit(1);
});
