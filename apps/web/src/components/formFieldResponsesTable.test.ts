import { describe, expect, it } from "bun:test";
import type { ReactElement } from "react";
import { hasPhotoAnswer, hasVideoAnswer } from "./formFieldResponsesTable";
import {
  getFlatConversationTableData,
  renderCellValue,
} from "./queryComponents/table/utils";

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

describe("hasPhotoAnswer", () => {
  it("treats an empty photo value as unanswered", () => {
    expect(hasPhotoAnswer("")).toBe(false);
    expect(hasPhotoAnswer("   ")).toBe(false);
    expect(hasPhotoAnswer(null)).toBe(false);
    expect(hasPhotoAnswer(undefined)).toBe(false);
  });

  it("treats a file id as answered", () => {
    expect(hasPhotoAnswer("file_123")).toBe(true);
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

  it("renders an empty photo answer as not answered without mounting FileDisplay", () => {
    const element = renderCellValue("", {
      inputType: "photo",
      inputConfiguration: { source: "both", camera: "choice" },
    } as never) as ReactElement;

    expect(textOf(element)).toContain("Not answered");
  });

  it("renders a photo value with the photo FileDisplay kind", () => {
    const element = renderCellValue("file_photo", {
      inputType: "photo",
      inputConfiguration: { source: "both", camera: "choice" },
    } as never) as ReactElement;

    expect((element.props as { kind?: string }).kind).toBe("photo");
  });

  it("renders an empty document answer without mounting FileDisplay", () => {
    const element = renderCellValue("", {
      inputType: "fileUpload",
      inputConfiguration: {},
    } as never) as ReactElement;

    expect(textOf(element)).toContain("No file uploaded");
  });

  it("renders a number answer with its visual prefix and suffix", () => {
    const numberConfig = {
      inputType: "number" as const,
      inputConfiguration: {
        prefix: "₹",
        suffix: "yrs",
        allowDecimals: false,
        showSlider: false,
      },
    };

    expect(textOf(renderCellValue("1250", numberConfig))).toBe("₹1250 yrs");
    expect(
      textOf(
        renderCellValue("1250", {
          inputType: "number",
          inputConfiguration: {
            suffix: "%",
            allowDecimals: false,
            showSlider: false,
          },
        }),
      ),
    ).toBe("1250%");
    expect(textOf(renderCellValue("", numberConfig))).toBe("");
  });
});

describe("client table export", () => {
  it("uses the stable photo link in flattened CSV data", () => {
    const data = getFlatConversationTableData([
      {
        fieldName: "ID photo",
        fieldValue: "photo_123",
        fieldConfiguration: {
          inputType: "photo",
          inputConfiguration: { source: "both", camera: "choice" },
        },
      },
    ]);

    expect(data["ID photo"]).toMatch(/\/api\/photo\/photo_123$/);
  });
});
