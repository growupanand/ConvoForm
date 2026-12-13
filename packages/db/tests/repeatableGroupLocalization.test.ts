import { describe, expect, it } from "bun:test";
import {
  DEFAULT_REPEATABLE_GROUP_MESSAGES,
  type RepeatableGroupMessages,
  formatRepeatableGroupEntryCount,
  formatRepeatableGroupQuestion,
  parseRepeatableGroupAnswer,
  validateRepeatableGroupEntries,
} from "../src/schema/formFields/repeatableGroup";

const config = {
  childFields: [
    { name: "Name", inputType: "text" as const },
    { name: "Email", inputType: "email" as const },
  ],
  minEntries: 1,
  maxEntries: 2,
};

function createHindiMessages(): RepeatableGroupMessages {
  return {
    ...DEFAULT_REPEATABLE_GROUP_MESSAGES,
    entryCount: (value) =>
      value.minEntries === value.maxEntries
        ? `${value.minEntries} प्रविष्टि`
        : `${value.minEntries} से ${value.maxEntries} प्रविष्टियों के बीच`,
    question: ({ fieldName, entryCount, childLabels, example }) =>
      `${fieldName}\n${entryCount} के साथ जवाब दें: ${childLabels}\n${example}`,
    reprompt: ({ error, entryCount, childLabels }) =>
      `${error}\n${entryCount} के साथ फिर जवाब दें: ${childLabels}`,
    validation: {
      ...DEFAULT_REPEATABLE_GROUP_MESSAGES.validation,
      required: "यह फ़ील्ड भरना ज़रूरी है",
      email: "सही ईमेल पता दर्ज करें",
      fieldRequired: (name) => `${name} भरना ज़रूरी है`,
      fieldMustBeText: (name) => `${name} टेक्स्ट होना चाहिए`,
    },
  };
}

describe("repeatable group localization", () => {
  it("keeps the default English copy byte-identical", () => {
    expect(formatRepeatableGroupEntryCount(config)).toBe(
      "between 1 and 2 entries",
    );
    expect(
      formatRepeatableGroupQuestion({
        fieldName: "Referrals",
        fieldDescription: "People you refer",
        config,
      }),
    ).toBe(`Referrals
People you refer

Reply with between 1 and 2 entries, one entry per line. On each line, separate these values with commas: Name, Email.
Example:
Alex, alex@example.com`);
  });

  it("uses localized messages and display labels while keeping default keys", () => {
    const messages = createHindiMessages();
    const question = formatRepeatableGroupQuestion({
      fieldName: "रेफ़रल",
      fieldDescription: "जिन्हें आप रेफ़र करते हैं",
      config,
      messages,
      displayChildLabels: { Name: "नाम", Email: "ईमेल" },
    });

    expect(question).toContain("नाम, ईमेल");
    expect(question).toContain("रेफ़रल");

    const validation = validateRepeatableGroupEntries(
      config,
      [{ Name: "अमित", Email: "not-an-email" }],
      messages,
      { Name: "नाम", Email: "ईमेल" },
    );

    expect(validation.isValid).toBe(false);
    if (validation.isValid) return;
    expect(validation.errors[0]?.childName).toBe("Email");
    expect(validation.errors[0]?.message).toBe("सही ईमेल पता दर्ज करें");
  });

  it("keeps stored entry keys in the default language", () => {
    const result = parseRepeatableGroupAnswer(
      '[{"Name":"अमित","Email":"amit@example.com"}]',
      config,
      {
        messages: createHindiMessages(),
        displayChildLabels: { Name: "नाम", Email: "ईमेल" },
      },
    );

    expect(result.isValid).toBe(true);
    if (!result.isValid) return;
    expect(result.entries).toEqual([
      { Name: "अमित", Email: "amit@example.com" },
    ]);
  });
});
