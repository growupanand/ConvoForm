import { describe, expect, it } from "bun:test";

import {
  filterHiddenFields,
  getHiddenFieldQuery,
  insertHiddenField,
} from "./hiddenFieldInsertion";

/** `|` marks the cursor, or both ends of a selection. `¦` is a literal pipe. */
function insertAt(marked: string, name = "city") {
  const [before = "", selected = "", after] = marked.split("|");
  const start = before.length;
  const isRange = after !== undefined;
  const text = (before + selected + (after ?? "")).replaceAll("¦", "|");
  const result = insertHiddenField(
    text,
    { start, end: isRange ? start + selected.length : start },
    name,
  );
  return `${result.text.slice(0, result.caret)}^${result.text.slice(result.caret)}`;
}

describe("getHiddenFieldQuery", () => {
  it("reads the name being typed at the cursor", () => {
    expect(getHiddenFieldQuery("Hi {{", 5)).toEqual({ start: 3, query: "" });
    expect(getHiddenFieldQuery("Hi {{ Ci", 8)).toEqual({
      start: 3,
      query: "ci",
    });
  });

  it("is null outside a name", () => {
    expect(getHiddenFieldQuery("Hi {", 4)).toBeNull();
    expect(getHiddenFieldQuery("Hi {{city}}", 11)).toBeNull();
    expect(getHiddenFieldQuery("Hi {{city|th", 12)).toBeNull();
    expect(getHiddenFieldQuery("Hi {{city", 2)).toBeNull();
  });
});

describe("filterHiddenFields", () => {
  it("lists prefix matches first", () => {
    const fields = ["home_city", "city", "source"];
    expect(filterHiddenFields(fields, "ci")).toEqual(["city", "home_city"]);
    expect(filterHiddenFields(fields, "")).toEqual(fields);
    expect(filterHiddenFields(fields, "zzz")).toEqual([]);
  });
});

describe("insertHiddenField", () => {
  it("inserts at the cursor or over the selection", () => {
    expect(insertAt("Hi | there")).toBe("Hi {{city}}^ there");
    expect(insertAt("Hi |Pune| office")).toBe("Hi {{city}}^ office");
  });

  it("completes an unfinished placeholder", () => {
    expect(insertAt("Hi {{ci| there")).toBe("Hi {{city}}^ there");
    expect(insertAt("Hi {{| and {{name}}")).toBe("Hi {{city}}^ and {{name}}");
  });

  it("replaces an existing name and keeps its fallback", () => {
    expect(insertAt("Hi {{na|me}}!")).toBe("Hi {{city}}^!");
    expect(insertAt("Hi {{na|me¦there}}!")).toBe("Hi {{city|there}}^!");
  });

  it("does not nest inside a fallback", () => {
    expect(insertAt("Hi {{name¦th|ere}}!")).toBe("Hi {{name|there}}{{city}}^!");
  });
});
