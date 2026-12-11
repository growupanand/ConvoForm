import { describe, expect, it } from "bun:test";
import { serializeCsv } from "./csv";

describe("serializeCsv", () => {
  it("keeps a JSON group value inside one cell", () => {
    const value = JSON.stringify([
      { Name: "Rahul", "mobile number": "234234234324" },
    ]);

    const csv = serializeCsv(
      [{ label: "references", key: "references" }],
      [{ references: value }],
    );

    expect(csv).toBe(
      '"references"\r\n"[{""Name"":""Rahul"",""mobile number"":""234234234324""}]"',
    );
  });

  it("escapes quotes, commas, and newlines in normal values", () => {
    const csv = serializeCsv(
      [
        { label: "Note", key: "note" },
        { label: "Count", key: "count" },
      ],
      [{ note: 'He said "hello", then left.\nNext line.', count: 2 }],
    );

    expect(csv).toBe(
      '"Note","Count"\r\n"He said ""hello"", then left.\nNext line.","2"',
    );
  });

  it("keeps headers and row values aligned", () => {
    const csv = serializeCsv(
      [
        { label: "Name", key: "name" },
        { label: "Email", key: "email" },
      ],
      [
        { name: "Asha", email: "asha@example.com" },
        { name: "", email: "" },
      ],
    );

    expect(csv).toBe('"Name","Email"\r\n"Asha","asha@example.com"\r\n"",""');
  });
});
