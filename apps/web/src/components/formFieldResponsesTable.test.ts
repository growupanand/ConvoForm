import { describe, expect, it } from "bun:test";
import type { ReactElement } from "react";
import { hasVideoAnswer } from "./formFieldResponsesTable";
import { renderCellValue } from "./queryComponents/table/utils";

function textOf(element: ReactElement | string | null) {
  if (element === null || typeof element === "string") {
    return element ?? "";
  }

  const children = (element.props as { children?: unknown }).children;
  return Array.isArray(children) ? children.join("") : String(children ?? "");
}

describe("hasVideoAnswer", () => {
  it("treats an empty video value as unanswered", () => {
    expect(hasVideoAnswer("")).toBe(false);
    expect(hasVideoAnswer("   ")).toBe(false);
    expect(hasVideoAnswer(null)).toBe(false);
    expect(hasVideoAnswer(undefined)).toBe(false);
  });

  it("treats a file id as answered", () => {
    expect(hasVideoAnswer("file_123")).toBe(true);
  });
});

describe("empty response cells", () => {
  it("renders an empty video answer without mounting FileDisplay", () => {
    const element = renderCellValue("", {
      inputType: "video",
      inputConfiguration: {},
    } as never) as ReactElement;

    expect(textOf(element)).toContain("No video recorded");
  });

  it("renders an empty document answer without mounting FileDisplay", () => {
    const element = renderCellValue("", {
      inputType: "fileUpload",
      inputConfiguration: {},
    } as never) as ReactElement;

    expect(textOf(element)).toContain("No file uploaded");
  });
});
