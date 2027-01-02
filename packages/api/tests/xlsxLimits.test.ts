import { describe, expect, it } from "bun:test";
import { deflateRawSync } from "node:zlib";
import { loadExcelWorkbook } from "../src/lib/spreadsheet/excel";
import {
  XLSX_LIMITS,
  isXlsxWithinLimits,
} from "../src/lib/spreadsheet/xlsxLimits";

/** A zip with one file. `declaredSize` can lie, as a hostile file would. */
function createArchive(content: string | Buffer, declaredSize?: number) {
  const name = Buffer.from("xl/worksheets/sheet1.xml");
  const raw = Buffer.from(content);
  const packed = deflateRawSync(raw);
  const size = declaredSize ?? raw.length;

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(size, 22);
  local.writeUInt16LE(name.length, 26);

  const directory = Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50, 0);
  directory.writeUInt16LE(8, 10);
  directory.writeUInt32LE(packed.length, 20);
  directory.writeUInt32LE(size, 24);
  directory.writeUInt16LE(name.length, 28);

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(directory.length + name.length, 12);
  end.writeUInt32LE(local.length + name.length + packed.length, 16);

  return Buffer.concat([local, name, packed, directory, name, end]);
}

describe("isXlsxWithinLimits", () => {
  it("accepts a normal sheet with whole-column rules", () => {
    const sheet = `<row><c r="A1"/><c r="B1"/></row>
      <mergeCell ref="A1:B1"/>
      <dataValidation type="list" sqref="A2:A1048576 C2:C1048576"/>
      <definedName name="list">Sheet1!$A$1:$A$50</definedName>`;

    expect(isXlsxWithinLimits(createArchive(sheet))).toBe(true);
  });

  it("rejects a small file that unpacks to a huge one, whatever it declares", () => {
    const bomb = Buffer.alloc(XLSX_LIMITS.unpackedBytes + 1, " ");

    const archive = createArchive(bomb, 10);
    expect(archive.length).toBeLessThan(100_000);
    expect(isXlsxWithinLimits(archive)).toBe(false);
  });

  it("rejects too many cells and ranges that cover too much", () => {
    for (const sheet of [
      '<c r="A1"/>'.repeat(XLSX_LIMITS.cells + 1),
      '<mergeCell ref="A1:XFD1048576"/>',
      '<dataValidation type="whole" sqref="A:XFD"/>',
      "<definedName name='x'>Sheet1!$A$1:$XFD$1048576</definedName>",
      "<definedName name='x'>'My sheet'!$1:$1000</definedName>",
    ]) {
      expect(isXlsxWithinLimits(createArchive(sheet))).toBe(false);
    }
  });

  it("rejects something that is not an archive", async () => {
    expect(isXlsxWithinLimits(Buffer.from("not a zip"))).toBe(false);
    await expect(
      loadExcelWorkbook(Buffer.from("not a zip")),
    ).rejects.toMatchObject({ code: "invalid_file" });
  });
});
