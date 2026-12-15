import { describe, expect, it, mock } from "bun:test";
import { backfillFormVersionDesigns } from "../src/formVersions/backfill";
import {
  FORM_SECTIONS_ENUMS,
  type FormDesignTheme,
} from "../src/schema/formDesigns";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "../src/schema/formVersions/snapshot";

const formDesigns = [
  {
    screenType: FORM_SECTIONS_ENUMS.defaultScreen,
    backgroundColor: "#F9FAFB",
    fontColor: "#020817",
    useDefaultDesign: true,
    theme: {
      buttonColor: "#2563EB",
      buttonTextColor: "#FFFFFF",
      accentColor: null,
      cornerRadius: "rounded",
      presetId: null,
      brandColor: null,
    } as FormDesignTheme,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  },
];

function legacySnapshot() {
  return {
    form: {
      id: "form_1",
      name: "Legacy",
      formFieldsOrders: [],
    },
    formFields: [],
  } as any;
}

function createBackfillDb({
  pages,
}: {
  pages: Array<Array<Record<string, unknown>>>;
}) {
  const remainingPages = [...pages];
  const findMany = mock(async () => remainingPages.shift() ?? []);
  const updateWhere = mock(async () => undefined);
  const updateSet = mock(() => ({ where: updateWhere }));
  const update = mock((_table: unknown) => ({ set: updateSet }));

  return {
    db: {
      query: { form: { findMany } },
      update,
    } as any,
    findMany,
    update,
    updateSet,
  };
}

describe("backfillFormVersionDesigns", () => {
  it("copies live designs into the latest snapshot and recomputes the hash", async () => {
    const draftSnapshot = buildFormVersionSnapshot(
      legacySnapshot().form,
      [],
      formDesigns,
    );
    const formRow = {
      id: "form_1",
      name: "Legacy",
      formDesigns,
      formVersions: [
        {
          id: "version_1",
          snapshot: legacySnapshot(),
        },
      ],
    };
    const { db, updateSet } = createBackfillDb({
      pages: [[formRow], []],
    });

    const result = await backfillFormVersionDesigns(db);

    expect(result).toEqual({ scanned: 1, updated: 1, skipped: 0 });
    expect(updateSet).toHaveBeenCalledTimes(1);
    const updatedValues = updateSet.mock.calls[0]?.[0] as {
      snapshot: any;
      snapshotHash: string;
    };
    expect(updatedValues.snapshot.formDesigns).toHaveLength(1);
    expect(updatedValues.snapshot.formDesigns[0].theme.buttonColor).toBe(
      "#2563EB",
    );
    expect(updatedValues.snapshotHash).toBe(
      hashFormVersionSnapshot(draftSnapshot),
    );
  });

  it("skips versions that already contain formDesigns", async () => {
    const snapshot = {
      ...legacySnapshot(),
      formDesigns: [],
    };
    const { db, update } = createBackfillDb({
      pages: [
        [
          {
            id: "form_1",
            name: "Done",
            formDesigns,
            formVersions: [{ id: "version_1", snapshot }],
          },
        ],
        [],
      ],
    });

    const result = await backfillFormVersionDesigns(db);

    expect(result).toEqual({ scanned: 1, updated: 0, skipped: 1 });
    expect(update).not.toHaveBeenCalled();
  });

  it("does not write in dry-run mode", async () => {
    const { db, update } = createBackfillDb({
      pages: [
        [
          {
            id: "form_1",
            name: "Legacy",
            formDesigns,
            formVersions: [{ id: "version_1", snapshot: legacySnapshot() }],
          },
        ],
        [],
      ],
    });
    const onWouldUpdate = mock();

    const result = await backfillFormVersionDesigns(db, {
      dryRun: true,
      onWouldUpdate,
    });

    expect(result).toEqual({ scanned: 1, updated: 0, skipped: 1 });
    expect(update).not.toHaveBeenCalled();
    expect(onWouldUpdate).toHaveBeenCalledWith({
      id: "form_1",
      name: "Legacy",
    });
  });
});
