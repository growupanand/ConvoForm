import { describe, expect, it } from "bun:test";
import type { FieldConfiguration } from "@convoform/db/src/schema";
import {
  buildFormAnalytics,
  buildQuestionAnswers,
} from "../src/lib/formAnalytics";
import {
  countChoiceOptions,
  getOtherAnswer,
  splitChoiceAnswer,
} from "../src/lib/formAnalytics/choiceAnswers";
import {
  getNumberBins,
  getNumberStats,
} from "../src/lib/formAnalytics/numberStats";
import type {
  AnalyticsConversation,
  AnalyticsField,
} from "../src/lib/formAnalytics/types";

const NOW = new Date("2026-12-26T12:00:00.000Z").getTime();
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const text: FieldConfiguration = { inputType: "text", inputConfiguration: {} };
const skills: FieldConfiguration = {
  inputType: "multipleChoice",
  inputConfiguration: {
    allowMultiple: true,
    options: [
      { id: "java", value: "Java" },
      { id: "pm", value: "Project Management" },
      { id: "ux", value: "UI/UX Design" },
    ],
  },
};

function field(
  id: string,
  fieldName: string,
  fieldConfiguration: FieldConfiguration = text,
): AnalyticsField {
  return { id, fieldName, fieldConfiguration };
}

const FIELDS = [
  field("name", "Full name"),
  field("skills", "Skills", skills),
  field("why", "Why this role?"),
];

let nextId = 0;

/** `answers` are in form order; null means not answered. */
function conversation(
  answers: (string | null)[],
  overrides: Partial<AnalyticsConversation> = {},
  fields: AnalyticsField[] = FIELDS,
): AnalyticsConversation {
  nextId += 1;
  const createdAt = overrides.createdAt ?? new Date(NOW - DAY);

  return {
    id: `conversation_${nextId}`,
    name: "New Conversation",
    createdAt,
    updatedAt: createdAt,
    finishedAt: null,
    isInProgress: false,
    channelType: null,
    currentFieldId: null,
    replyNeededFollowUp: null,
    formFieldResponses: fields.map((question, index) => ({
      ...question,
      fieldDescription: question.fieldName,
      fieldValue: answers[index] ?? null,
    })),
    ...overrides,
  };
}

function analyze(
  conversations: AnalyticsConversation[],
  fields: AnalyticsField[] = FIELDS,
) {
  return buildFormAnalytics({ fields, conversations, now: NOW });
}

describe("buildFormAnalytics totals", () => {
  it("does not count people who are still filling in the form", () => {
    const result = analyze([
      conversation([null, null, null], {
        isInProgress: true,
        updatedAt: new Date(NOW),
      }),
      conversation([null, null, null]),
      conversation(["Asha", null, null]),
    ]);

    expect(result.liveCount).toBe(1);
    expect(result.respondentCount).toBe(2);
    expect(result.leftWithoutAnswerCount).toBe(1);
    expect(result.questions[0]?.leftHereCount).toBe(1);
  });

  it("uses the median time, so one slow person does not move it", () => {
    const createdAt = new Date(NOW - 2 * DAY);
    const finishedAfter = (ms: number) =>
      conversation(["A", "Java", "B"], {
        createdAt,
        finishedAt: new Date(createdAt.getTime() + ms),
      });

    const result = analyze([
      finishedAfter(1 * MINUTE),
      finishedAfter(2 * MINUTE),
      finishedAfter(1 * DAY),
    ]);

    expect(result.finishedCount).toBe(3);
    expect(result.medianFinishTimeMs).toBe(2 * MINUTE);
  });

  it("returns empty totals for a form without responses", () => {
    const result = analyze([]);

    expect(result).toMatchObject({
      respondentCount: 0,
      finishedCount: 0,
      medianFinishTimeMs: null,
      mostAnswersByOnePerson: 0,
      lastStartedAt: null,
      people: [],
    });
    expect(result.questions.map(({ id }) => id)).toEqual([
      "name",
      "skills",
      "why",
    ]);
  });

  it("ignores removed questions in how far anyone got", () => {
    const result = analyze([
      conversation(["1", "2", "A"], {}, [
        field("phone", "Phone"),
        field("fax", "Fax"),
        field("name", "Full name"),
      ]),
    ]);

    expect(result.mostAnswersByOnePerson).toBe(1);
    // The table per person still shows them.
    expect(result.people?.[0]?.answeredQuestionIds).toHaveLength(3);
  });

  it("sends every answer while there are few respondents", () => {
    const many = Array.from({ length: 30 }, () => conversation(["A"]));

    expect(analyze(many.slice(1)).questions[0]?.latestAnswers).toHaveLength(29);
    expect(analyze(many).questions[0]?.latestAnswers).toHaveLength(10);
  });

  it("lists each person only while there are few of them", () => {
    const many = Array.from({ length: 30 }, () => conversation(["A"]));

    expect(analyze(many.slice(1)).people).toHaveLength(29);
    expect(analyze(many).people).toBeNull();
  });
});

describe("buildFormAnalytics drop-off", () => {
  it("attributes a left response to the first unanswered question", () => {
    const result = analyze([
      conversation(["A", null, null]),
      conversation(["B", "Java", null]),
      conversation(["C", "Java", null]),
    ]);

    expect(
      result.questions.map(({ answeredCount, leftHereCount }) => [
        answeredCount,
        leftHereCount,
      ]),
    ).toEqual([
      [3, 0],
      [2, 1],
      [0, 2],
    ]);
  });

  it("prefers the question the respondent was on", () => {
    const result = analyze([
      conversation(["A", null, null], { currentFieldId: "why" }),
    ]);

    expect(result.people?.[0]?.leftAtQuestionId).toBe("why");
  });

  it("reports people who answered everything but never finished", () => {
    const result = analyze([conversation(["A", "Java", "Because"])]);

    expect(result.leftAfterLastQuestionCount).toBe(1);
    expect(result.finishedCount).toBe(0);
    expect(result.questions.every((q) => q.leftHereCount === 0)).toBe(true);
  });

  it("counts every person who left exactly once", () => {
    const result = analyze([
      conversation([null, null, null]),
      conversation(["A", null, null]),
      conversation(["A", "Java", "B"]),
      conversation(["A", "Java", "B"], { finishedAt: new Date(NOW) }),
    ]);
    const leftAtQuestions = result.questions.reduce(
      (sum, question) => sum + question.leftHereCount,
      0,
    );

    expect(leftAtQuestions + result.leftAfterLastQuestionCount).toBe(
      result.respondentCount - result.finishedCount,
    );
  });
});

describe("buildFormAnalytics questions", () => {
  it("keeps a renamed question together and uses its current name", () => {
    const oldFields = [field("name", "Name")];
    const result = analyze(
      [
        conversation(["Asha"], {}, [field("name", "Full name")]),
        conversation(["Ravi"], {}, oldFields),
      ],
      [field("name", "Full name")],
    );

    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]).toMatchObject({
      fieldName: "Full name",
      answeredCount: 2,
    });
  });

  it("keeps two questions with the same name apart", () => {
    const fields = [field("a", "Budget"), field("b", "Budget")];
    const result = analyze([conversation(["1", "2"], {}, fields)], fields);

    expect(result.questions.map(({ answeredCount }) => answeredCount)).toEqual([
      1, 1,
    ]);
  });

  it("matches old rows without field ids by name", () => {
    const old = conversation(["Asha", null, null]);
    old.formFieldResponses = old.formFieldResponses.map(
      ({ id: _id, ...response }) => response,
    );

    const result = analyze([old]);

    expect(result.questions).toHaveLength(3);
    expect(result.questions[0]?.answeredCount).toBe(1);
    expect(result.questions[1]?.leftHereCount).toBe(1);
  });

  it("lists removed questions last, and only when someone reached them", () => {
    const oldFields = [
      field("phone", "Phone"),
      field("name", "Full name"),
      field("unused", "Unused"),
    ];
    const result = analyze([conversation(["123", null, null], {}, oldFields)]);

    expect(
      result.questions.map(({ id, isRemoved }) => [id, isRemoved]),
    ).toEqual([
      ["name", false],
      ["skills", false],
      ["why", false],
      ["phone", true],
    ]);
  });

  it("attributes follow-ups to the question that was asked again", () => {
    const result = analyze([
      // Name accepted, skills rejected twice then accepted, why rejected.
      conversation(["A", "Java", null], {
        replyNeededFollowUp: [false, true, true, false, true],
      }),
    ]);

    expect(result.questions.map(({ followUpCount }) => followUpCount)).toEqual([
      0, 1, 1,
    ]);
  });

  it("numbers unnamed respondents from the oldest", () => {
    const result = analyze([
      conversation(["A"]),
      conversation(["B"], { name: "Asha Rao" }),
      conversation(["C"]),
    ]);

    expect(result.people?.map(({ name }) => name)).toEqual([
      "Response 3",
      "Asha Rao",
      "Response 1",
    ]);
  });

  it("reads the oldest rows, which have no field type and raw JSON values", () => {
    const fields = [
      field("age", "Age", {
        inputType: "number",
        inputConfiguration: {},
      } as FieldConfiguration),
      field("skills", "Skills", skills),
      field("name", "Full name"),
      field("email", "Email"),
      field("score", "Score"),
    ];
    const values = [25, ["Java", "UI/UX Design"], { first: "Asha" }, "  ", 0];
    const old = conversation([], {}, fields);
    old.formFieldResponses = fields.map(({ fieldName }, index) => ({
      fieldName,
      fieldValue: values[index],
    }));

    const result = analyze([old], fields);
    const [age, skill, name, email, score] = result.questions;

    expect(result.questions).toHaveLength(5);
    expect(age?.summary).toMatchObject({ stats: { median: 25 } });
    expect(skill?.latestAnswers[0]?.value).toBe("Java, UI/UX Design");
    expect(skill?.summary).toMatchObject({
      options: [
        { label: "Java", count: 1 },
        { label: "UI/UX Design", count: 1 },
        { label: "Project Management", count: 0 },
      ],
      other: null,
    });
    expect(name?.latestAnswers[0]?.value).toBe('{"first":"Asha"}');
    expect(email).toMatchObject({ answeredCount: 0, leftHereCount: 1 });
    // Zero is an answer, not a missing one.
    expect(score?.latestAnswers[0]?.value).toBe("0");
  });

  it("ignores answers from before a question became a number", () => {
    const age = field("age", "Age", {
      inputType: "number",
      inputConfiguration: { suffix: "yrs" },
    });
    const result = analyze(
      [
        conversation(["25"], {}, [age]),
        conversation(["about thirty"], {}, [field("age", "Age")]),
      ],
      [age],
    );

    expect(result.questions[0]?.answeredCount).toBe(2);
    expect(result.questions[0]?.summary).toMatchObject({
      type: "number",
      suffix: "yrs",
      stats: { min: 25, max: 25, median: 25 },
    });
  });

  it("summarizes ratings over the full scale", () => {
    const rating = field("r", "Rate us", {
      inputType: "rating",
      inputConfiguration: {
        maxRating: 5,
        requireConfirmation: false,
        iconType: "STAR",
      },
    });
    const result = analyze(
      ["5", "4", "4"].map((value) => conversation([value], {}, [rating])),
      [rating],
    );
    const summary = result.questions[0]?.summary;

    if (summary?.type !== "rating") throw new Error("Expected a rating");
    expect(summary.average).toBeCloseTo(4.333, 2);
    expect(summary.distribution.map(({ count }) => count)).toEqual([
      0, 0, 0, 2, 1,
    ]);
  });

  it("counts file types, files about to be deleted and missing files", () => {
    const resume = field("cv", "Resume", {
      inputType: "fileUpload",
      inputConfiguration: {
        maxFileSize: 1,
        maxFiles: 1,
        allowedFileTypes: ["application/pdf"],
        allowedExtensions: [".pdf"],
      },
    });
    const file = (id: string, days: number | null, mimeType: string) => ({
      id,
      mimeType,
      expiresAt: days === null ? null : new Date(NOW + days * DAY),
      isDeleted: false,
    });

    const result = buildFormAnalytics({
      fields: [resume],
      conversations: ["soon", "later", "expired", "gone"].map((id) =>
        conversation([id], {}, [resume]),
      ),
      files: [
        file("soon", 3, "application/pdf"),
        file("later", 20, "image/jpeg"),
        file("expired", -1, "application/pdf"),
      ],
      now: NOW,
    });

    expect(result.questions[0]?.summary).toEqual({
      type: "file",
      fileTypes: [
        { label: "PDF", count: 2 },
        { label: "JPG", count: 1 },
      ],
      expiringSoonCount: 1,
      unavailableCount: 2,
    });
  });

  it("counts entries per person for repeatable groups", () => {
    const references = field("refs", "References", {
      inputType: "repeatableGroup",
      inputConfiguration: {
        childFields: [{ name: "name", inputType: "text", required: true }],
      },
    } as unknown as FieldConfiguration);
    const result = analyze(
      [
        conversation(['[{"name":"A"},{"name":"B"}]'], {}, [references]),
        conversation(['[{"name":"C"}]'], {}, [references]),
      ],
      [references],
    );

    expect(result.questions[0]?.summary).toEqual({
      type: "group",
      totalEntries: 3,
      distribution: [
        { entries: 1, count: 1 },
        { entries: 2, count: 1 },
      ],
    });
  });
});

describe("choice answers", () => {
  const options = [
    { id: "java", value: "Java" },
    { id: "js", value: "JavaScript" },
    { id: "sales", value: "Sales, retail" },
    { id: "retail", value: "Retail" },
  ];
  const split = (value: string, allowMultiple = true) => {
    const { picked, unknown } = splitChoiceAnswer({
      value,
      options,
      allowMultiple,
    });
    return { picked: picked.map((option) => option.id), unknown };
  };

  it("splits several picks into separate options", () => {
    expect(split("Java, Retail")).toEqual({
      picked: ["java", "retail"],
      unknown: [],
    });
  });

  it("does not confuse options that share a prefix or contain a comma", () => {
    expect(split("JavaScript, Sales, retail")).toEqual({
      picked: ["js", "sales"],
      unknown: [],
    });
  });

  it("keeps unknown text and the options around it", () => {
    expect(split("Java, Cobol, Retail")).toEqual({
      picked: ["java", "retail"],
      unknown: ["Cobol"],
    });
  });

  it("does not split the answer to a single-choice question", () => {
    expect(split("Java, but only a little", false)).toEqual({
      picked: [],
      unknown: ["Java, but only a little"],
    });
  });

  it("shows unpicked options, sorts by count and joins renamed ones", () => {
    const answers = [
      {
        value: "Right away",
        options: [{ id: "now", value: "Right away" }],
        allowMultiple: false,
      },
      {
        value: "45 days",
        options: [{ id: "now", value: "Immediately" }],
        allowMultiple: false,
      },
      {
        // Saved before options had ids.
        value: "Immediately",
        options: [{ value: "Immediately" }],
        allowMultiple: false,
      },
    ];
    const counts = countChoiceOptions(
      [
        { id: "1m", value: "1 month" },
        { id: "now", value: "Immediately" },
        { id: "later", value: "Later" },
        { value: "Something else", isOther: true },
      ],
      answers,
    );

    expect(counts).toEqual([
      { label: "Immediately", count: 2 },
      { label: "1 month", count: 0 },
      { label: "Later", count: 0 },
    ]);
    expect(answers.map(getOtherAnswer)).toEqual([null, "45 days", null]);
  });
});

describe("buildQuestionAnswers", () => {
  const answersTo = (
    questionId: string,
    conversations: AnalyticsConversation[],
  ) =>
    buildQuestionAnswers(
      { fields: FIELDS, conversations, now: NOW },
      questionId,
    );

  it("returns every answer, also when the page shows only the latest", () => {
    const conversations = Array.from({ length: 40 }, (_, index) =>
      conversation([`Person ${index}`]),
    );

    expect(
      analyze(conversations).questions[0]?.latestAnswers.length,
    ).toBeLessThan(40);
    expect(answersTo("name", conversations)).toHaveLength(40);
  });

  it("has no name for respondents who did not give one", () => {
    const names = answersTo("name", [
      conversation(["A"]),
      conversation(["B"], { name: "Asha Rao" }),
    ]).map(({ personName }) => personName);

    expect(names).toEqual([null, "Asha Rao"]);
  });

  it("returns only what people typed themselves for a choice question", () => {
    const conversations = [
      conversation(["A", "Java"]),
      conversation(["B", "Java, Cobol"]),
    ];

    expect(
      answersTo("skills", conversations).map(({ value }) => value),
    ).toEqual(["Cobol"]);
    expect(analyze(conversations).questions[1]?.summary).toMatchObject({
      other: { label: "Other answers", count: 1 },
    });
  });

  it("returns nothing for an unknown question", () => {
    expect(answersTo("missing", [conversation(["A"])])).toEqual([]);
  });
});

describe("number stats", () => {
  it("returns the median and quartiles", () => {
    expect(getNumberStats([4, 1, 3, 2, 5])).toMatchObject({
      min: 1,
      lowerQuartile: 2,
      median: 3,
      upperQuartile: 4,
      max: 5,
    });
    expect(getNumberStats([])).toBeNull();
  });

  it.each([
    [[1, 2, 3, 4, 5]],
    [[0.1, 0.2, 0.3, 0.35]],
    [[-20, -3, 0, 14, 99]],
    [[300_000, 1_100_000, 3_200_000, 700_000]],
  ])("puts every value of %j in exactly one bin", (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const bins = getNumberBins(sorted);

    expect(bins.length).toBeGreaterThan(1);
    expect(bins.length).toBeLessThanOrEqual(8);
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(values.length);
    expect(bins[0]?.from).toBeLessThanOrEqual(sorted[0] as number);
    expect(bins.at(-1)?.to).toBeGreaterThanOrEqual(sorted.at(-1) as number);
  });

  it("does not split whole numbers into fractions", () => {
    expect(getNumberBins([1, 2, 2, 3])).toEqual([
      { from: 1, to: 1, count: 1 },
      { from: 2, to: 2, count: 2 },
      { from: 3, to: 3, count: 1 },
    ]);
    expect(getNumberBins([0, 5, 9, 30])[1]).toEqual({
      from: 5,
      to: 9,
      count: 2,
    });
  });

  it("has no bins when every answer is the same", () => {
    expect(getNumberBins([25, 25])).toEqual([]);
  });
});
