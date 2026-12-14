import { describe, expect, it } from "bun:test";

import ExcelJS from "exceljs";
import { readShareLinkFile } from "./shareLinkFile";

describe("readShareLinkFile", () => {
  it("reads an Excel workbook", async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Links");
    worksheet.addRow(["Advisor Code", "Name"]);
    worksheet.addRow(["AD-001", "Asha"]);
    worksheet.addRow(["AD-002", "Rahul"]);

    const buffer = await workbook.xlsx.writeBuffer();
    const file = new File([new Uint8Array(buffer)], "links.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    expect(await readShareLinkFile(file)).toEqual({
      headers: ["Advisor Code", "Name"],
      rows: [
        ["AD-001", "Asha"],
        ["AD-002", "Rahul"],
      ],
    });
  });

  it("reads date cells as calendar dates", async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Links");
    worksheet.addRow(["advisor_code", "start_date"]);
    worksheet.addRow(["AD-001", new Date(Date.UTC(2026, 11, 14))]);
    worksheet.getRow(2).getCell(2).numFmt = "yyyy-mm-dd";

    const buffer = await workbook.xlsx.writeBuffer();
    const file = new File([new Uint8Array(buffer)], "links.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    expect((await readShareLinkFile(file)).rows).toEqual([
      ["AD-001", "2026-12-14"],
    ]);
  });

  it("reads a UTF-16LE CSV file", async () => {
    const text = "Advisor Code,Name\r\nAD-001,Asha\r\n";
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes[0] = 0xff;
    bytes[1] = 0xfe;
    for (let index = 0; index < text.length; index++) {
      bytes[2 + index * 2] = text.charCodeAt(index) & 0xff;
      bytes[3 + index * 2] = text.charCodeAt(index) >> 8;
    }

    const file = new File([bytes], "links.csv", { type: "text/csv" });

    expect(await readShareLinkFile(file)).toEqual({
      headers: ["Advisor Code", "Name"],
      rows: [["AD-001", "Asha"]],
    });
  });

  it("forces tabs for a .tsv file even when a field contains a comma", async () => {
    const file = new File(
      ["Advisor Name, Full\tEmail\nAsha, R\tasha@example.com"],
      "links.tsv",
      { type: "text/tab-separated-values" },
    );

    expect(await readShareLinkFile(file)).toEqual({
      headers: ["Advisor Name, Full", "Email"],
      rows: [["Asha, R", "asha@example.com"]],
    });
  });

  it("rejects unsupported files", async () => {
    const file = new File(["hello"], "links.xls", {
      type: "application/vnd.ms-excel",
    });

    await expect(readShareLinkFile(file)).rejects.toThrow(
      "Old .xls files are not supported",
    );
  });
});
