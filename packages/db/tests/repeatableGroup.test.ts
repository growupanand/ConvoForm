import { describe, expect, it } from "bun:test";
import { z } from "zod/v4";
import {
  CONTACTS_PRESET_CHILD_FIELDS,
  getRepeatableGroupDefaultConfig,
  getRepeatableGroupResponseEntries,
  parseRepeatableGroupAnswer,
  repeatableGroupInputConfigSchema,
  validateRepeatableGroupEntries,
} from "../src/schema/formFields/repeatableGroup";
import { repeatableGroupFieldConfigurationSchema } from "../src/schema/formFields/validation";

const contactsConfig = getRepeatableGroupDefaultConfig("contacts");

describe("repeatable group schema", () => {
  it("fills defaults for min and max entries", () => {
    const parsed = repeatableGroupInputConfigSchema.parse({
      childFields: CONTACTS_PRESET_CHILD_FIELDS,
    });

    expect(parsed.minEntries).toBe(1);
    expect(parsed.maxEntries).toBe(4);
  });

  it("accepts a full field configuration", () => {
    const parsed = repeatableGroupFieldConfigurationSchema.parse({
      inputType: "repeatableGroup",
      inputConfiguration: contactsConfig,
    });

    expect(parsed.inputConfiguration.childFields).toHaveLength(3);
  });

  it("rejects min entries of 0", () => {
    const result = repeatableGroupInputConfigSchema.safeParse({
      ...contactsConfig,
      minEntries: 0,
    });

    expect(result.success).toBe(false);
  });

  it("rejects max entries above the hard cap", () => {
    const result = repeatableGroupInputConfigSchema.safeParse({
      ...contactsConfig,
      maxEntries: 11,
    });

    expect(result.success).toBe(false);
  });

  it("rejects more than five child fields", () => {
    const result = repeatableGroupInputConfigSchema.safeParse({
      ...contactsConfig,
      childFields: Array.from({ length: 6 }, (_, index) => ({
        name: `Field ${index + 1}`,
        inputType: "text",
      })),
    });

    expect(result.success).toBe(false);
  });

  it("rejects min entries greater than max entries", () => {
    const result = repeatableGroupInputConfigSchema.safeParse({
      ...contactsConfig,
      minEntries: 4,
      maxEntries: 2,
    });

    expect(result.success).toBe(false);
  });

  it("rejects duplicate child field names", () => {
    const result = repeatableGroupInputConfigSchema.safeParse({
      ...contactsConfig,
      childFields: [
        { name: "Name", inputType: "text" },
        { name: "name", inputType: "text" },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects unsupported child input types", () => {
    const result = repeatableGroupInputConfigSchema.safeParse({
      ...contactsConfig,
      childFields: [{ name: "Date", inputType: "datePicker" }],
    });

    expect(result.success).toBe(false);
  });
});

describe("repeatable group entry validation", () => {
  it("accepts valid text, phone and email values", () => {
    const result = validateRepeatableGroupEntries(contactsConfig, [
      {
        Name: "Rahul",
        Phone: "+91 98765 43210",
        Email: "rahul@example.com",
      },
    ]);

    expect(result).toEqual({
      isValid: true,
      entries: [
        {
          Name: "Rahul",
          Phone: "+91 98765 43210",
          Email: "rahul@example.com",
        },
      ],
    });
  });

  it("rejects an invalid phone with the fixed message", () => {
    const result = validateRepeatableGroupEntries(contactsConfig, [
      {
        Name: "Rahul",
        Phone: "call me",
        Email: "rahul@example.com",
      },
    ]);

    expect(result.isValid).toBe(false);
    expect(
      result.isValid ? [] : result.errors.map((error) => error.message),
    ).toContain("Enter a valid phone number");
  });

  it("rejects an invalid email with the fixed message", () => {
    const result = validateRepeatableGroupEntries(contactsConfig, [
      {
        Name: "Rahul",
        Phone: "+91 98765 43210",
        Email: "not-an-email",
      },
    ]);

    expect(result.isValid).toBe(false);
    expect(
      result.isValid ? [] : result.errors.map((error) => error.message),
    ).toContain("Enter a valid email address");
  });

  it("rejects an empty text child", () => {
    const result = validateRepeatableGroupEntries(contactsConfig, [
      {
        Name: " ",
        Phone: "+91 98765 43210",
        Email: "rahul@example.com",
      },
    ]);

    expect(result.isValid).toBe(false);
  });

  it("rejects unknown child keys", () => {
    const result = validateRepeatableGroupEntries(contactsConfig, [
      {
        Name: "Rahul",
        Phone: "+91 98765 43210",
        Email: "rahul@example.com",
        Company: "Acme",
      },
    ]);

    expect(result.isValid).toBe(false);
  });

  it("rejects values over the text field maximum", () => {
    const result = validateRepeatableGroupEntries(contactsConfig, [
      {
        Name: "x".repeat(256),
        Phone: "+91 98765 43210",
        Email: "rahul@example.com",
      },
    ]);

    expect(result.isValid).toBe(false);
  });

  it("rejects fewer entries than the minimum", () => {
    const result = validateRepeatableGroupEntries(
      { ...contactsConfig, minEntries: 2 },
      [],
    );

    expect(result.isValid).toBe(false);
    expect(
      result.isValid ? [] : result.errors.map((error) => error.message),
    ).toContain("Add at least 2 entries");
  });

  it("rejects more entries than the maximum", () => {
    const entry = {
      Name: "Rahul",
      Phone: "+91 98765 43210",
      Email: "rahul@example.com",
    };
    const result = validateRepeatableGroupEntries(
      { ...contactsConfig, maxEntries: 1 },
      [entry, entry],
    );

    expect(result.isValid).toBe(false);
  });
});

describe("repeatable group answer parsing", () => {
  it("parses one channel entry per line with comma-separated children", () => {
    const result = parseRepeatableGroupAnswer(
      [
        "Rahul, +91 98765 43210, rahul@example.com",
        "Priya, 9876543210, priya@example.com",
      ].join("\n"),
      contactsConfig,
    );

    expect(result).toEqual({
      isValid: true,
      entries: [
        {
          Name: "Rahul",
          Phone: "+91 98765 43210",
          Email: "rahul@example.com",
        },
        {
          Name: "Priya",
          Phone: "9876543210",
          Email: "priya@example.com",
        },
      ],
    });
  });

  it("accepts a JSON answer from the web client", () => {
    const entries = [
      {
        Name: "Rahul",
        Phone: "+91 98765 43210",
        Email: "rahul@example.com",
      },
    ];
    const result = parseRepeatableGroupAnswer(
      JSON.stringify(entries),
      contactsConfig,
    );

    expect(result).toEqual({ isValid: true, entries });
  });

  it("rejects a line with the wrong number of values", () => {
    const result = parseRepeatableGroupAnswer(
      "Rahul, rahul@example.com",
      contactsConfig,
    );

    expect(result.isValid).toBe(false);
    expect(result.isValid ? "" : result.error).toContain(
      "Line 1 needs 3 values",
    );
  });

  it("rejects an invalid channel email", () => {
    const result = parseRepeatableGroupAnswer(
      "Rahul, +91 98765 43210, not-an-email",
      contactsConfig,
    );

    expect(result.isValid).toBe(false);
    expect(result.isValid ? "" : result.error).toContain(
      "Enter a valid email address",
    );
  });

  it("rejects a JSON answer with too few entries", () => {
    const result = parseRepeatableGroupAnswer(JSON.stringify([]), {
      ...contactsConfig,
      minEntries: 1,
    });

    expect(result.isValid).toBe(false);
  });

  it("rejects a JSON answer with unknown keys", () => {
    const result = parseRepeatableGroupAnswer(
      JSON.stringify([
        {
          Name: "Rahul",
          Phone: "+91 98765 43210",
          Email: "rahul@example.com",
          Company: "Acme",
        },
      ]),
      contactsConfig,
    );

    expect(result.isValid).toBe(false);
  });
});

describe("repeatable group response discriminator", () => {
  const groupValue = JSON.stringify([
    { Name: "Rahul", Phone: "+91 98765 43210", Email: "rahul@example.com" },
  ]);

  it("parses a group response using its own group snapshot (group switched to text later)", () => {
    const entries = getRepeatableGroupResponseEntries(groupValue, {
      inputType: "repeatableGroup",
    });

    expect(entries).toHaveLength(1);
    expect(entries?.[0]?.Name).toBe("Rahul");
  });

  it("does not parse an old group response when the response snapshot says text", () => {
    const entries = getRepeatableGroupResponseEntries(groupValue, {
      inputType: "text",
    });

    expect(entries).toBeNull();
  });

  it("renders a text answer that looks like JSON as plain text (text -> group switch)", () => {
    const entries = getRepeatableGroupResponseEntries('{"a":1}', {
      inputType: "text",
    });

    expect(entries).toBeNull();
  });

  it("handles a malformed group value without throwing", () => {
    const entries = getRepeatableGroupResponseEntries("plain text", {
      inputType: "repeatableGroup",
    });

    expect(entries).toEqual([]);
  });
});

describe("repeatable group schema is part of the field configuration union", () => {
  it("discriminates repeatableGroup from text", () => {
    const schema = z.discriminatedUnion("inputType", [
      repeatableGroupFieldConfigurationSchema,
      z.object({
        inputType: z.literal("text"),
        inputConfiguration: z.object({}),
      }),
    ]);

    expect(
      schema.safeParse({
        inputType: "repeatableGroup",
        inputConfiguration: contactsConfig,
      }).success,
    ).toBe(true);
    expect(
      schema.safeParse({ inputType: "text", inputConfiguration: {} }).success,
    ).toBe(true);
  });
});
