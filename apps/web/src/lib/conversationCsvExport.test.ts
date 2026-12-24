import { describe, expect, it } from "bun:test";
import type { FormFieldResponses } from "@convoform/db/src/schema";
import {
  buildExpandedCsvLayout,
  buildExpandedCsvRowValues,
} from "./conversationCsvExport";
import { serializeCsv } from "./csv";

const GROUP_CONFIG = {
  inputType: "repeatableGroup" as const,
  inputConfiguration: {
    childFields: [
      { name: "Name", inputType: "text" as const },
      { name: "Phone", inputType: "phone" as const },
      { name: "Email", inputType: "email" as const },
    ],
    minEntries: 1,
    maxEntries: 4,
  },
};

function groupResponse(
  entries: Array<Record<string, string>> | null,
  overrides: Partial<FormFieldResponses> = {},
): FormFieldResponses {
  return {
    id: "field-group",
    fieldName: "Referral contacts",
    fieldDescription: "People you are referring",
    fieldConfiguration: GROUP_CONFIG,
    fieldValue: entries === null ? null : JSON.stringify(entries),
    ...overrides,
  } as FormFieldResponses;
}

function textResponse(
  fieldName: string,
  fieldValue: string | null,
): FormFieldResponses {
  return {
    id: `field-${fieldName}`,
    fieldName,
    fieldDescription: fieldName,
    fieldConfiguration: {
      inputType: "text",
      inputConfiguration: { isParagraph: false, maxLength: 255 },
    },
    fieldValue,
  } as FormFieldResponses;
}

describe("expanded repeatable group CSV export", () => {
  it("creates one column per child field per entry", () => {
    const layout = buildExpandedCsvLayout([
      [
        textResponse("Name", "Asha"),
        groupResponse([
          {
            Name: "Rahul",
            Phone: "+91 98765 43210",
            Email: "rahul@example.com",
          },
          {
            Name: "Priya",
            Phone: "+91 98765 43211",
            Email: "priya@example.com",
          },
        ]),
      ],
    ]);

    expect(layout.hasRepeatableGroups).toBe(true);
    expect(layout.columns.map((column) => column.label)).toEqual([
      "Name",
      "Referral contacts 1 - Name",
      "Referral contacts 1 - Phone",
      "Referral contacts 1 - Email",
      "Referral contacts 2 - Name",
      "Referral contacts 2 - Phone",
      "Referral contacts 2 - Email",
    ]);
  });

  it("uses the largest entry count across exported conversations", () => {
    const layout = buildExpandedCsvLayout([
      [groupResponse([{ Name: "One", Phone: "1", Email: "a@b.com" }])],
      [
        groupResponse([
          { Name: "One", Phone: "1", Email: "a@b.com" },
          { Name: "Two", Phone: "2", Email: "b@b.com" },
          { Name: "Three", Phone: "3", Email: "c@b.com" },
        ]),
      ],
    ]);

    expect(
      layout.columns.filter((column) => column.label.endsWith("- Name")),
    ).toHaveLength(3);
  });

  it("keeps columns for removed child fields stored in older entries", () => {
    const layout = buildExpandedCsvLayout([
      [
        groupResponse([
          {
            Name: "Rahul",
            Phone: "9876543210",
            Email: "rahul@example.com",
            LinkedIn: "linkedin.com/in/rahul",
          },
        ]),
      ],
    ]);

    expect(layout.columns.map((column) => column.label)).toEqual([
      "Referral contacts 1 - Name",
      "Referral contacts 1 - Phone",
      "Referral contacts 1 - Email",
      "Referral contacts 1 - LinkedIn",
    ]);
  });

  it("fills each entry cell and leaves missing entries blank", () => {
    const responses = [
      textResponse("Name", "Asha"),
      groupResponse([
        {
          Name: "Rahul",
          Phone: "+91 98765 43210",
          Email: "rahul@example.com",
        },
      ]),
    ];
    const layout = buildExpandedCsvLayout([
      responses,
      [
        textResponse("Name", "Someone else"),
        groupResponse([
          { Name: "Someone else", Phone: "2", Email: "other@example.com" },
          { Name: "Another", Phone: "3", Email: "another@example.com" },
        ]),
      ],
    ]);

    const row = buildExpandedCsvRowValues(responses, layout, {
      Name: "Asha",
      "Referral contacts": responses[1]?.fieldValue ?? "",
    });

    expect(row[layout.columns[0]?.key ?? ""]).toBe("Asha");
    expect(row[layout.columns[1]?.key ?? ""]).toBe("Rahul");
    expect(row[layout.columns[2]?.key ?? ""]).toBe("+91 98765 43210");
    expect(row[layout.columns[3]?.key ?? ""]).toBe("rahul@example.com");
    expect(row[layout.columns[4]?.key ?? ""]).toBe("");
    expect(row[layout.columns[5]?.key ?? ""]).toBe("");
    expect(row[layout.columns[6]?.key ?? ""]).toBe("");
  });

  it("serializes expanded values into separate CSV cells", () => {
    const responses = [
      groupResponse([
        {
          Name: 'Rahul, "R"',
          Phone: "+91 98765 43210",
          Email: "rahul@example.com",
        },
      ]),
    ];
    const layout = buildExpandedCsvLayout([responses]);
    const row = buildExpandedCsvRowValues(responses, layout, {});

    expect(serializeCsv(layout.columns, [row])).toBe(
      '"Referral contacts 1 - Name","Referral contacts 1 - Phone","Referral contacts 1 - Email"\r\n"Rahul, ""R""","+91 98765 43210","rahul@example.com"',
    );
  });

  it("gives empty group responses one set of blank columns", () => {
    const layout = buildExpandedCsvLayout([[groupResponse(null)]]);
    const row = buildExpandedCsvRowValues([groupResponse(null)], layout, {});

    expect(layout.columns).toHaveLength(3);
    expect(Object.values(row)).toEqual(["", "", ""]);
  });

  it("reports when there are no repeatable group fields", () => {
    const layout = buildExpandedCsvLayout([
      [textResponse("Name", "Asha"), textResponse("Email", "a@b.com")],
    ]);

    expect(layout.hasRepeatableGroups).toBe(false);
    expect(layout.columns.map((column) => column.label)).toEqual([
      "Name",
      "Email",
    ]);
  });

  it("expands multiple group fields independently in first-seen order", () => {
    const secondGroupConfig = {
      inputType: "repeatableGroup" as const,
      inputConfiguration: {
        childFields: [{ name: "Label", inputType: "text" as const }],
        minEntries: 1,
        maxEntries: 2,
      },
    };
    const secondGroup = {
      id: "field-experience",
      fieldName: "Experience",
      fieldDescription: "Experience",
      fieldConfiguration: secondGroupConfig,
      fieldValue: JSON.stringify([{ Label: "Tutor" }, { Label: "Mentor" }]),
    } as FormFieldResponses;

    const layout = buildExpandedCsvLayout([
      [
        groupResponse([{ Name: "Rahul", Phone: "1", Email: "a@b.com" }]),
        secondGroup,
      ],
    ]);
    const row = buildExpandedCsvRowValues(
      [
        groupResponse([{ Name: "Rahul", Phone: "1", Email: "a@b.com" }]),
        secondGroup,
      ],
      layout,
      {},
    );

    expect(layout.columns.map((column) => column.label)).toEqual([
      "Referral contacts 1 - Name",
      "Referral contacts 1 - Phone",
      "Referral contacts 1 - Email",
      "Experience 1 - Label",
      "Experience 2 - Label",
    ]);
    expect(row[layout.columns[3]?.key ?? ""]).toBe("Tutor");
    expect(row[layout.columns[4]?.key ?? ""]).toBe("Mentor");
  });
});
