import { describe, expect, it } from "bun:test";

import { parseDelimitedText, tableFromMatrix } from "./shareLinkParser";
import { ShareLinkFileError } from "./shareLinks";

describe("parseDelimitedText", () => {
  it("reads quoted commas, quotes and newlines", () => {
    const csv = [
      '"Advisor Code","Note"',
      '"AD-001","He said ""hello"", then left.',
      'Next line."',
    ].join("\n");

    expect(parseDelimitedText(csv)).toEqual([
      ["Advisor Code", "Note"],
      ["AD-001", 'He said "hello", then left.\nNext line.'],
    ]);
  });

  it("strips the BOM and detects tabs", () => {
    const tsv = "\uFEFFAdvisor Code\tName\r\nAD-001\tAsha\r\n";

    expect(parseDelimitedText(tsv)).toEqual([
      ["Advisor Code", "Name"],
      ["AD-001", "Asha"],
    ]);
  });

  it("detects semicolon-separated files", () => {
    const csv = "Advisor Code;Name\nAD-001;Asha";

    expect(parseDelimitedText(csv)).toEqual([
      ["Advisor Code", "Name"],
      ["AD-001", "Asha"],
    ]);
  });

  it("uses a forced tab delimiter when a TSV field contains a comma", () => {
    const tsv = "Advisor Name, Full\tEmail\nAsha, R\tasha@example.com";

    expect(parseDelimitedText(tsv, { delimiter: "\t" })).toEqual([
      ["Advisor Name, Full", "Email"],
      ["Asha, R", "asha@example.com"],
    ]);
  });

  it("rejects an unclosed quote", () => {
    expect(() => parseDelimitedText('advisor_code\n"AD-001\nAD-002\n')).toThrow(
      "unclosed quote",
    );
  });
});

describe("tableFromMatrix", () => {
  it("removes blank rows and trims trailing empty header cells", () => {
    const table = tableFromMatrix([
      ["Advisor Code", "Name", "", ""],
      ["AD-001", "Asha", "", ""],
      ["", "", "", ""],
      ["AD-002", "Rahul"],
    ]);

    expect(table).toEqual({
      headers: ["Advisor Code", "Name"],
      rows: [
        ["AD-001", "Asha", "", ""],
        ["AD-002", "Rahul"],
      ],
    });
  });

  it("keeps data that sits under an unnamed column", () => {
    const table = tableFromMatrix([
      ["Advisor Code"],
      ["AD-001", "extra"],
      ["AD-002", "more"],
    ]);

    expect(table).toEqual({
      headers: ["Advisor Code", ""],
      rows: [
        ["AD-001", "extra"],
        ["AD-002", "more"],
      ],
    });
  });

  it("rejects empty files and header-only files", () => {
    expect(() => tableFromMatrix([])).toThrow(ShareLinkFileError);
    expect(() => tableFromMatrix([["advisor_code"]])).toThrow(
      "This file has no data rows",
    );
  });
});
