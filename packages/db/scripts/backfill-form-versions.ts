import { db } from "../src/db";
import { backfillFormVersions } from "../src/formVersions/backfill";

/**
 * Backfill a v1 snapshot for every open form that has no version yet.
 *
 * Idempotent. Run from the repo root:
 *   bun run backfill:form-versions
 *   bun run backfill:form-versions -- --dry-run
 */
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const result = await backfillFormVersions(db, {
    dryRun,
    onWouldCreate: ({ id, name }) => {
      console.log(`[dry-run] would create v1 for form ${id} (${name})`);
    },
  });

  if (dryRun) {
    console.log(
      `Scanned ${result.scanned} published forms. Dry run: 0 inserted, ${result.skipped} skipped.`,
    );
    return;
  }

  console.log(
    `Scanned ${result.scanned} published forms. Created ${result.created} v1 snapshots, ${result.skipped} skipped.`,
  );
}

main().catch((error) => {
  console.error("Failed to backfill form versions");
  console.error(error);
  process.exit(1);
});
