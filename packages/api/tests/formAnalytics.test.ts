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
    leadTemperature: null,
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
      hasFewRespondents: true,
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
  });

  it("sends every answer while there are few respondents", () => {
    const many = Array.from({ length: 30 }, () => conversation(["A"]));

    expect(analyze(many.slice(1)).questions[0]?.latestAnswers).toHaveLength(29);
    expect(analyze(many).questions[0]?.latestAnswers).toHaveLength(10);
  });

  it("has few respondents below 30", () => {
    const many = Array.from({ length: 30 }, () => conversation(["A"]));

    expect(analyze(many.slice(1)).hasFewRespondents).toBe(true);
    expect(analyze(many).hasFewRespondents).toBe(false);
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

    expect(result.questions.map(({ leftHereCount }) => leftHereCount)).toEqual([
      0, 0, 1,
    ]);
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

describe("buildFormAnalytics period", () => {
  // Late enough that New Delhi is already in the next month.
  const now = new Date("2026-12-31T20:00:00.000Z").getTime();
  const at = (date: string, overrides: Partial<AnalyticsConversation> = {}) =>
    conversation([null, null, null], {
      createdAt: new Date(date),
      ...overrides,
    });
  const build = (
    conversations: AnalyticsConversation[],
    range: "30d" | "90d" | "12m" | "all",
    timeZone = "UTC",
  ) =>
    buildFormAnalytics({
      fields: FIELDS,
      conversations,
      period: { range, timeZone },
      now,
    });

  it("counts only responses of the period, in the viewer's calendar", () => {
    const conversations = [
      at("2026-12-02T19:00:00Z"),
      at("2026-12-01T19:00:00Z"),
      at("2026-10-04T00:00:00Z"),
      at("2026-01-01T00:00:00Z"),
      at("2025-12-31T23:00:00Z"),
    ];
    const count = (range: "30d" | "90d" | "12m" | "all", timeZone?: string) =>
      build(conversations, range, timeZone).respondentCount;

    expect(count("30d")).toBe(1);
    expect(count("90d")).toBe(3);
    expect(count("12m")).toBe(4);
    expect(count("all")).toBe(5);
    // There it is January 1, and the first response came on December 3.
    expect(count("30d", "Asia/Kolkata")).toBe(1);
    expect(build(conversations, "30d", "Asia/Kolkata").since).toBe(
      "2026-12-03",
    );
  });

  it("compares with as many days right before the period", () => {
    const finished = (date: string) =>
      at(date, { finishedAt: new Date(Date.parse(date) + MINUTE) });
    const conversations = [
      at("2026-12-02T08:00:00Z"),
      finished("2026-12-01T08:00:00Z"),
      at("2026-11-15T08:00:00Z"),
      finished("2026-11-02T08:00:00Z"),
      at("2026-11-01T08:00:00Z"),
    ];

    expect(build(conversations, "30d").previous).toEqual({
      respondentCount: 3,
      finishedCount: 2,
      leftWithoutAnswerCount: 1,
      medianFinishTimeMs: MINUTE,
    });
    expect(build(conversations, "all").previous).toBeNull();
  });

  it("shows the same kind of page for every range", () => {
    const old = Array.from({ length: 30 }, () => at("2026-01-05T08:00:00Z"));
    const conversations = [at("2026-12-30T08:00:00Z"), ...old];

    for (const range of ["30d", "90d", "12m", "all"] as const) {
      const result = build(conversations, range);
      expect(result.hasFewRespondents).toBe(false);
      expect(result.allTimeRespondentCount).toBe(31);
    }
  });

  it("has every day of the period, and they add up to the total", () => {
    const conversations = [
      at("2026-12-30T08:00:00Z", {
        finishedAt: new Date("2026-12-30T08:01:00Z"),
      }),
      at("2026-12-30T09:00:00Z"),
      at("2026-11-02T08:00:00Z"),
      at("2026-02-28T08:00:00Z"),
    ];
    const expected = { "30d": [30, 2], "90d": [90, 3], "12m": [365, 4] };

    for (const range of ["30d", "90d", "12m"] as const) {
      const { timeline } = build(conversations, range);
      const total = timeline.reduce((sum, d) => sum + d.respondentCount, 0);
      expect([timeline.length, total]).toEqual(expected[range]);
      expect(timeline.at(-1)?.day).toBe("2026-12-31");
      expect(timeline.at(-2)).toMatchObject({
        day: "2026-12-30",
        respondentCount: 2,
        finishedCount: 1,
        leftWithoutAnswerCount: 1,
      });
    }
  });

  it("goes from the first to the last response for all time", () => {
    const getEnds = (...dates: string[]) => {
      const { timeline } = build(
        dates.map((date) => at(date)),
        "all",
      );
      return [timeline.length, timeline[0]?.day, timeline.at(-1)?.day];
    };

    expect(getEnds("2024-05-20T08:00:00Z", "2024-02-10T08:00:00Z")).toEqual([
      101,
      "2024-02-10",
      "2024-05-20",
    ]);
    // A form that was used on one day still gets a line.
    expect(getEnds("2024-05-20T08:00:00Z")).toEqual([
      7,
      "2024-05-14",
      "2024-05-20",
    ]);
  });

  it("puts each published version on its day and skips older ones", () => {
    const { timeline } = buildFormAnalytics({
      fields: FIELDS,
      conversations: [at("2026-12-30T08:00:00Z")],
      versions: [
        { versionNumber: 1, publishedAt: new Date("2026-01-01T08:00:00Z") },
        { versionNumber: 2, publishedAt: new Date("2026-12-10T08:00:00Z") },
        { versionNumber: 3, publishedAt: new Date("2026-12-10T19:00:00Z") },
      ],
      period: { range: "30d", timeZone: "UTC" },
      now,
    });

    expect(
      timeline
        .filter(({ publishedVersions }) => publishedVersions.length > 0)
        .map(({ day, publishedVersions }) => [day, publishedVersions]),
    ).toEqual([["2026-12-10", [2, 3]]]);
  });

  it("limits the full answer list of a question to the period", () => {
    const conversations = [
      conversation(["New", null, null], {
        createdAt: new Date("2026-12-30T08:00:00Z"),
      }),
      conversation(["Old", null, null], {
        createdAt: new Date("2026-06-01T08:00:00Z"),
      }),
    ];
    const getValues = (range: "30d" | "all") =>
      buildQuestionAnswers(
        {
          fields: FIELDS,
          conversations,
          period: { range, timeZone: "UTC" },
          now,
        },
        FIELDS[0]?.id ?? "",
      ).map(({ value }) => value);

    expect(getValues("30d")).toEqual(["New"]);
    expect(getValues("all")).toEqual(["New", "Old"]);
  });
});

describe("buildFormAnalytics leads", () => {
  const lead = (value: string, score = 0.9, createdAt = new Date(NOW - DAY)) =>
    conversation(["Asha", "Java", "Because"], {
      createdAt,
      leadTemperature: {
        value,
        score,
        provider: "test",
        timestamp: createdAt,
      },
    });

  it("counts leads per temperature and leaves out unreliable labels", () => {
    expect(
      analyze([lead("Hot"), lead("Hot"), lead("Cold"), lead("Warm", 0.4)])
        .leads,
    ).toEqual([
      { temperature: "Hot", count: 2 },
      { temperature: "Warm", count: 0 },
      { temperature: "Cold", count: 1 },
    ]);
  });

  it("has none only when no response was ever labelled", () => {
    expect(analyze([conversation(["Asha", null, null])]).leads).toBeNull();
    expect(
      buildFormAnalytics({
        fields: FIELDS,
        conversations: [lead("Hot", 0.9, new Date(NOW - 50 * DAY))],
        period: { range: "30d", timeZone: "UTC" },
        now: NOW,
      }).leads?.map(({ count }) => count),
    ).toEqual([0, 0, 0]);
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
