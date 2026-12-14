import { describe, expect, it } from "bun:test";

import { MAX_TRACKING_PARAM_VALUE_LENGTH } from "@convoform/db/src/schema";
import {
  buildShareLinkCsv,
  buildShareLinkTemplate,
  planShareLinks,
  shareLinksFileName,
} from "./shareLinks";

const formUrl = "https://convoform.com/view/form_123";

describe("planShareLinks", () => {
  const table = {
    headers: ["Advisor Code", "Name", "Budget"],
    rows: [
      [" AD-001 ", "Asha", "₹20L"],
      ["AD-002", "Rahul", ""],
      ["", "No values", ""],
    ],
  };

  it("maps normalized headers and builds one link per row", () => {
    const plan = planShareLinks({
      table,
      hiddenFields: ["advisor_code", "budget"],
      formUrl,
    });

    expect(plan.mappings).toEqual([
      {
        columnIndex: 0,
        label: "Advisor Code",
        hiddenField: "advisor_code",
      },
      {
        columnIndex: 1,
        label: "Name",
        hiddenField: null,
      },
      {
        columnIndex: 2,
        label: "Budget",
        hiddenField: "budget",
      },
    ]);
    expect(plan.rows.map((row) => row.link)).toEqual([
      "https://convoform.com/view/form_123?advisor_code=AD-001&budget=%E2%82%B920L",
      "https://convoform.com/view/form_123?advisor_code=AD-002",
      "",
    ]);
    expect(plan.summary).toMatchObject({
      rowCount: 3,
      mappedColumnCount: 2,
      unmatchedColumns: ["Name"],
      missingHiddenFields: [],
      rowsWithoutValues: 1,
      longValueCount: 0,
    });
  });

  it("reports hidden fields that are not in the file", () => {
    const plan = planShareLinks({
      table,
      hiddenFields: ["advisor_code", "campaign"],
      formUrl,
    });

    expect(plan.summary.missingHiddenFields).toEqual(["campaign"]);
    expect(plan.rows[0]?.link).toBe(
      "https://convoform.com/view/form_123?advisor_code=AD-001",
    );
  });

  it("uses only the first column for a hidden field", () => {
    const plan = planShareLinks({
      table: {
        headers: ["advisor_code", "Advisor Code"],
        rows: [["AD-001", "AD-002"]],
      },
      hiddenFields: ["advisor_code"],
      formUrl,
    });

    expect(plan.mappings[0]?.hiddenField).toBe("advisor_code");
    expect(plan.mappings[1]?.hiddenField).toBeNull();
    expect(plan.rows[0]?.link).toBe(
      "https://convoform.com/view/form_123?advisor_code=AD-001",
    );
  });

  it("keeps source headers and renames only the generated link column", () => {
    const plan = planShareLinks({
      table: {
        headers: ["Name", "Name", "form_link"],
        rows: [["Asha", "Rahul", "existing"]],
      },
      hiddenFields: ["advisor_code"],
      formUrl,
    });

    expect(plan.columns.map((column) => column.label)).toEqual([
      "Name",
      "Name",
      "form_link",
      "form_link (2)",
    ]);
    expect(plan.columns.map((column) => column.key)).toEqual([
      "column_0",
      "column_1",
      "column_2",
      "form_link",
    ]);
  });

  it("preserves values under an unnamed column", () => {
    const plan = planShareLinks({
      table: {
        headers: ["Advisor Code", ""],
        rows: [["AD-001", "extra"]],
      },
      hiddenFields: ["advisor_code"],
      formUrl,
    });

    expect(plan.columns.map((column) => column.label)).toEqual([
      "Advisor Code",
      "Column 2",
      "form_link",
    ]);
    expect(buildShareLinkCsv(plan).rows[0]).toEqual({
      column_0: "AD-001",
      column_1: "extra",
      form_link: "https://convoform.com/view/form_123?advisor_code=AD-001",
    });
  });

  it("warns about values longer than the stored limit", () => {
    const plan = planShareLinks({
      table: {
        headers: ["advisor_code"],
        rows: [["x".repeat(MAX_TRACKING_PARAM_VALUE_LENGTH + 1)]],
      },
      hiddenFields: ["advisor_code"],
      formUrl,
    });

    expect(plan.summary.longValueCount).toBe(1);
  });

  it("leaves the link empty when a row has no hidden values", () => {
    const plan = planShareLinks({
      table: { headers: ["Name"], rows: [["Asha"]] },
      hiddenFields: [],
      formUrl,
    });

    expect(plan.summary.mappedColumnCount).toBe(0);
    expect(plan.rows[0]?.link).toBe("");
  });
});

describe("buildShareLinkCsv", () => {
  it("keeps source values and appends the link column", () => {
    const plan = planShareLinks({
      table: {
        headers: ["Advisor Code", "Name"],
        rows: [[" AD-001 ", "Asha"]],
      },
      hiddenFields: ["advisor_code"],
      formUrl,
    });

    expect(buildShareLinkCsv(plan)).toEqual({
      headers: [
        { key: "column_0", label: "Advisor Code" },
        { key: "column_1", label: "Name" },
        { key: "form_link", label: "form_link" },
      ],
      rows: [
        {
          column_0: " AD-001 ",
          column_1: "Asha",
          form_link: "https://convoform.com/view/form_123?advisor_code=AD-001",
        },
      ],
    });
  });
});

describe("buildShareLinkTemplate", () => {
  it("uses the declared hidden fields as headers", () => {
    expect(buildShareLinkTemplate(["advisor_code", "budget"])).toEqual([
      { key: "advisor_code", label: "advisor_code" },
      { key: "budget", label: "budget" },
    ]);
  });
});

describe("shareLinksFileName", () => {
  it("turns the form name into a safe file name", () => {
    expect(shareLinksFileName("  Study Abroad / UK  ", "share-links")).toBe(
      "study-abroad-uk-share-links.csv",
    );
    expect(shareLinksFileName("", "share-links")).toBe("form-share-links.csv");
  });
});
