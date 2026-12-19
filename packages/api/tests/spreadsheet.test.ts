import { describe, expect, it } from "bun:test";
import ExcelJS from "exceljs";

import { syncConversationToSpreadsheet } from "../src/actions/spreadsheet/syncConversation";
import {
  assertHeaderRowNotMerged,
  assertValidHeaderRow,
  buildSpreadsheetColumns,
  detectHeaderRow,
} from "../src/lib/spreadsheet/columns";
import { buildExcelRows } from "../src/lib/spreadsheet/download";
import { buildFilledExcel } from "../src/lib/spreadsheet/excel";
import { buildSpreadsheetForm } from "../src/lib/spreadsheet/form";
import { appendGoogleSheetRow } from "../src/lib/spreadsheet/google";
import {
  getTrackingValueKey,
  resolveTrackingColumns,
} from "../src/lib/spreadsheet/tracking";

describe("spreadsheet header detection", () => {
  it("uses row 1 when the first row has headers", () => {
    const detection = detectHeaderRow([
      ["Name", "Email"],
      ["Asha", "asha@example.com"],
    ]);

    expect(detection.headerRow).toBe(1);
    expect(detection.candidates).toContain(1);
  });

  it("skips blank leading rows", () => {
    const detection = detectHeaderRow([
      [],
      ["", ""],
      ["Name", "Phone"],
      ["Asha", "+977 9800000000"],
    ]);

    expect(detection.headerRow).toBe(3);
  });

  it("rejects duplicate header names", () => {
    expect(() =>
      assertValidHeaderRow({
        header: ["Name", "name"],
        allRowsEmpty: false,
      }),
    ).toThrow(/Duplicate column header/);
  });

  it("rejects a merged header row", () => {
    expect(() =>
      assertHeaderRowNotMerged({
        headerRow: 1,
        merges: [{ startRowIndex: 0, endRowIndex: 1 }],
      }),
    ).toThrow(/merged cells/i);
  });

  it("suggests types and leaves internal tracking columns unchecked", () => {
    const columns = buildSpreadsheetColumns({
      header: ["Full Name", "Date of birth", "Counselor", "Amount paid"],
      sampleRows: [
        ["Asha", "2004-04-12", "Rita", "0"],
        ["Bikash", "2003-11-02", "Rita", "5000"],
      ],
    });

    const byHeader = Object.fromEntries(
      columns.map((column) => [column.headerText, column]),
    );

    expect(byHeader["Full Name"]?.suggestedSelected).toBe(true);
    expect(byHeader["Date of birth"]?.suggestedInputType).toBe("datePicker");
    expect(byHeader.Counselor?.suggestedSelected).toBe(false);
    expect(byHeader["Amount paid"]?.suggestedSelected).toBe(false);
  });
});

describe("spreadsheet column selection", () => {
  it("creates form fields in sheet order and keeps unselected columns unmapped", () => {
    const built = buildSpreadsheetForm({
      columns: [
        {
          columnIndex: 0,
          columnLetter: "A",
          headerText: "Status",
          selected: false,
        },
        {
          columnIndex: 1,
          columnLetter: "B",
          headerText: "Name",
          selected: true,
          fieldName: "Full name",
          fieldDescription: "Ask for the student's full name.",
          inputType: "text",
        },
        {
          columnIndex: 2,
          columnLetter: "C",
          headerText: "Intake",
          selected: true,
          inputType: "multipleChoice",
          options: ["Fall 2026", "Spring 2027"],
        },
      ],
    });

    expect(built.formFields.map((field) => field.fieldName)).toEqual([
      "Full name",
      "Intake",
    ]);
    expect(built.formFields[1]?.fieldConfiguration).toEqual({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [{ value: "Fall 2026" }, { value: "Spring 2027" }],
      },
    });
    expect(built.mapping).toEqual([
      {
        columnIndex: 0,
        columnLetter: "A",
        headerText: "Status",
        selected: false,
        formFieldId: null,
      },
      {
        columnIndex: 1,
        columnLetter: "B",
        headerText: "Name",
        selected: true,
        formFieldId: null,
      },
      {
        columnIndex: 2,
        columnLetter: "C",
        headerText: "Intake",
        selected: true,
        formFieldId: null,
      },
    ]);
  });

  it("rejects a selection with no columns", () => {
    expect(() =>
      buildSpreadsheetForm({
        columns: [
          {
            columnIndex: 0,
            columnLetter: "A",
            headerText: "Status",
            selected: false,
          },
        ],
      }),
    ).toThrow(/at least one column/i);
  });
});

describe("google sheet append", () => {
  const mapping = [
    {
      columnIndex: 0,
      columnLetter: "A",
      headerText: "Name",
      selected: true,
      formFieldId: "field-name",
    },
    {
      columnIndex: 1,
      columnLetter: "B",
      headerText: "Email",
      selected: false,
      formFieldId: null,
    },
    {
      columnIndex: 2,
      columnLetter: "C",
      headerText: "Country",
      selected: true,
      formFieldId: "field-country",
    },
  ];

  it("appends one row in the mapped columns only", async () => {
    const calls: Array<{ type: string; payload: unknown }> = [];
    const client = {
      readRows: async (input: unknown) => {
        calls.push({ type: "readRows", payload: input });
        return [["Name", "Email", "Country"]];
      },
      appendRow: async (input: unknown) => {
        calls.push({ type: "appendRow", payload: input });
      },
    };

    await appendGoogleSheetRow({
      client: client as never,
      spreadsheetId: "sheet-1",
      tabTitle: "Leads",
      headerRow: 1,
      mapping,
      answerByFieldId: {
        "field-name": "Asha",
        "field-country": "Nepal",
      },
    });

    expect(calls.map((call) => call.type)).toEqual(["readRows", "appendRow"]);
    expect(calls[1]?.payload).toEqual({
      spreadsheetId: "sheet-1",
      tabTitle: "Leads",
      values: ["Asha", "", "Nepal"],
    });
  });

  it("writes hidden-field columns from tracking metadata", async () => {
    const trackingMapping = [
      ...mapping,
      {
        columnIndex: 3,
        columnLetter: "D",
        headerText: "advisor_code",
        selected: false,
        formFieldId: null,
      },
    ];
    const calls: Array<{ type: string; payload: unknown }> = [];
    const client = {
      readRows: async (input: unknown) => {
        calls.push({ type: "readRows", payload: input });
        return [["Name", "Email", "Country", "advisor_code"]];
      },
      appendRow: async (input: unknown) => {
        calls.push({ type: "appendRow", payload: input });
      },
    };

    expect(
      resolveTrackingColumns({
        mapping: trackingMapping,
        hiddenFields: ["advisor_code"],
      }),
    ).toEqual([
      {
        columnIndex: 3,
        headerText: "advisor_code",
        hiddenFieldName: "advisor_code",
      },
    ]);

    await appendGoogleSheetRow({
      client: client as never,
      spreadsheetId: "sheet-1",
      tabTitle: "Leads",
      headerRow: 1,
      mapping: trackingMapping,
      answerByFieldId: {
        "field-name": "Asha",
        "field-country": "Nepal",
      },
      trackingColumns: [
        {
          columnIndex: 3,
          headerText: "advisor_code",
          hiddenFieldName: "advisor_code",
          value: "RAVI01",
        },
      ],
    });

    expect(calls[1]?.payload).toEqual({
      spreadsheetId: "sheet-1",
      tabTitle: "Leads",
      values: ["Asha", "", "Nepal", "RAVI01"],
    });
  });

  it("stops when a saved header no longer matches", async () => {
    const client = {
      readRows: async () => [["Full name", "Email", "Country"]],
      appendRow: async () => {
        throw new Error("should not append");
      },
    };

    await expect(
      appendGoogleSheetRow({
        client: client as never,
        spreadsheetId: "sheet-1",
        tabTitle: "Leads",
        headerRow: 1,
        mapping,
        answerByFieldId: { "field-name": "Asha" },
      }),
    ).rejects.toThrow(/header changed/i);
  });

  it("does not create a spreadsheet when Google denies access", async () => {
    const appendRow = async () => {
      throw Object.assign(new Error("Forbidden"), { code: 403 });
    };

    const client = {
      readRows: async () => [["Name", "Email", "Country"]],
      appendRow,
    };

    await expect(
      appendGoogleSheetRow({
        client: client as never,
        spreadsheetId: "sheet-1",
        tabTitle: "Leads",
        headerRow: 1,
        mapping,
        answerByFieldId: { "field-name": "Asha" },
      }),
    ).rejects.toThrow("Forbidden");
  });
});

describe("spreadsheet sync guards", () => {
  const conversation = {
    id: "conversation-1",
    formId: "form-1",
    finishedAt: null,
    metaData: {},
    formFieldResponses: [],
  };

  it("does not write unfinished conversations", async () => {
    const ctx = {
      db: {
        query: {
          formSpreadsheet: {
            findFirst: () => {
              throw new Error("should not query");
            },
          },
        },
      },
    };

    const result = await syncConversationToSpreadsheet(
      conversation as never,
      ctx as never,
    );

    expect(result).toEqual({ status: "skipped" });
  });

  it("does not write owner previews", async () => {
    const ctx = {
      db: {
        query: {
          formSpreadsheet: {
            findFirst: () => {
              throw new Error("should not query");
            },
          },
        },
      },
    };

    const result = await syncConversationToSpreadsheet(
      {
        ...conversation,
        finishedAt: new Date(),
        metaData: { isOwnerPreview: true },
      } as never,
      ctx as never,
    );

    expect(result).toEqual({ status: "skipped" });
  });

  it("does not write Excel sources to Google", async () => {
    const ctx = {
      db: {
        query: {
          formSpreadsheet: {
            findFirst: async () => ({
              id: "source-1",
              sourceType: "excel_upload",
            }),
          },
        },
      },
    };

    const result = await syncConversationToSpreadsheet(
      { ...conversation, finishedAt: new Date() } as never,
      ctx as never,
    );

    expect(result).toEqual({ status: "skipped" });
  });
});

describe("excel download", () => {
  it("renders photo answers as a stable authenticated link", () => {
    const rows = buildExcelRows(
      [
        {
          finishedAt: new Date(),
          metaData: {},
          formFieldResponses: [
            {
              id: "field-photo",
              fieldValue: "photo_file_123",
              fieldConfiguration: { inputType: "photo" },
            },
          ],
        },
      ] as never,
      [
        {
          columnIndex: 0,
          columnLetter: "A",
          headerText: "ID photo",
          selected: true,
          formFieldId: "field-photo",
        },
      ],
    );

    expect(rows[0]?.["field-photo"]).toMatch(/\/api\/photo\/photo_file_123$/);
  });

  it("keeps repeatable group answers as the stored JSON string", () => {
    const groupValue = JSON.stringify([
      { Name: "Asha", Phone: "+977 9800000000", Email: "asha@example.com" },
    ]);
    const rows = buildExcelRows(
      [
        {
          finishedAt: new Date(),
          metaData: {},
          formFieldResponses: [
            {
              id: "field-group",
              fieldValue: groupValue,
              fieldConfiguration: {
                inputType: "repeatableGroup",
              },
            },
          ],
        },
      ] as never,
      [
        {
          columnIndex: 0,
          columnLetter: "A",
          headerText: "Referral contacts",
          selected: true,
          formFieldId: "field-group",
        },
      ],
    );

    expect(rows).toEqual([{ "field-group": groupValue }]);
  });

  it("appends one row per finished, non-preview conversation and leaves the original bytes alone", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Leads");
    sheet.addRow(["Name", "Email", "Country"]);
    sheet.addRow(["Existing", "existing@example.com", "Nepal"]);
    const original = Buffer.from(await workbook.xlsx.writeBuffer());
    const originalCopy = Buffer.from(original);

    const mapping = [
      {
        columnIndex: 0,
        columnLetter: "A",
        headerText: "Name",
        selected: true,
        formFieldId: "field-name",
      },
      {
        columnIndex: 1,
        columnLetter: "B",
        headerText: "Email",
        selected: false,
        formFieldId: null,
      },
      {
        columnIndex: 2,
        columnLetter: "C",
        headerText: "Country",
        selected: true,
        formFieldId: "field-country",
      },
    ];

    const rows = buildExcelRows(
      [
        {
          finishedAt: new Date(),
          metaData: {},
          formFieldResponses: [
            { id: "field-name", fieldValue: "Asha" },
            { id: "field-country", fieldValue: "India" },
            { id: "field-email", fieldValue: "asha@example.com" },
          ],
        },
        {
          finishedAt: new Date(),
          metaData: { isOwnerPreview: true },
          formFieldResponses: [
            { id: "field-name", fieldValue: "Owner preview" },
          ],
        },
        {
          finishedAt: null,
          metaData: {},
          formFieldResponses: [{ id: "field-name", fieldValue: "Unfinished" }],
        },
      ] as never,
      mapping,
    );

    expect(rows).toEqual([{ "field-name": "Asha", "field-country": "India" }]);

    const filled = await buildFilledExcel({
      buffer: original,
      tabName: "Leads",
      headerRow: 1,
      mapping,
      rows,
    });

    expect(original.equals(originalCopy)).toBe(true);

    const output = new ExcelJS.Workbook();
    await output.xlsx.load(filled as never);
    const outputSheet = output.getWorksheet("Leads");

    expect(outputSheet?.getCell("A2").text).toBe("Existing");
    expect(outputSheet?.getCell("A3").text).toBe("Asha");
    expect(outputSheet?.getCell("B3").text).toBe("");
    expect(outputSheet?.getCell("C3").text).toBe("India");
    expect(outputSheet?.actualRowCount).toBe(3);
  });

  it("fills a hidden-field column from tracking metadata", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Leads");
    sheet.addRow(["Name", "advisor_code"]);
    sheet.addRow(["Existing", "OLD01"]);
    const original = Buffer.from(await workbook.xlsx.writeBuffer());

    const mapping = [
      {
        columnIndex: 0,
        columnLetter: "A",
        headerText: "Name",
        selected: true,
        formFieldId: "field-name",
      },
      {
        columnIndex: 1,
        columnLetter: "B",
        headerText: "advisor_code",
        selected: false,
        formFieldId: null,
      },
    ];

    const rows = buildExcelRows(
      [
        {
          finishedAt: new Date(),
          metaData: { trackingParams: { advisor_code: "RAVI01" } },
          formFieldResponses: [{ id: "field-name", fieldValue: "Asha" }],
        },
      ] as never,
      mapping,
      { hiddenFields: ["advisor_code"] },
    );

    expect(rows).toEqual([
      {
        "field-name": "Asha",
        [getTrackingValueKey(1)]: "RAVI01",
      },
    ]);

    const filled = await buildFilledExcel({
      buffer: original,
      tabName: "Leads",
      headerRow: 1,
      mapping,
      rows,
      trackingColumns: [{ columnIndex: 1, valueKey: getTrackingValueKey(1) }],
    });

    const output = new ExcelJS.Workbook();
    await output.xlsx.load(filled as never);
    const outputSheet = output.getWorksheet("Leads");

    expect(outputSheet?.getCell("A2").text).toBe("Existing");
    expect(outputSheet?.getCell("A3").text).toBe("Asha");
    expect(outputSheet?.getCell("B3").text).toBe("RAVI01");
  });
});
