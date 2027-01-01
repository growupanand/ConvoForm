import { describe, expect, it } from "bun:test";
import type { QuestionAnalytics } from "@convoform/api";
import {
  arrangeQuestions,
  describeDropOff,
  filterAnswers,
  getFunnelSteps,
  groupDates,
} from "./analytics.utils";

const questions = (counts: Record<string, number>) =>
  Object.entries(counts).map(([fieldName, leftHereCount]) => ({
    fieldName,
    leftHereCount,
  }));

/** Dates are stored as the respondent's local midnight in UTC. */
const localDay = (year: number, month: number, day: number) =>
  new Date(year, month - 1, day).toISOString();

describe("describeDropOff", () => {
  it.each([
    [{ Name: 0, Email: 0 }, "Nobody left at a question."],
    [
      { Name: 58, Email: 4, Resume: 8 },
      "The first question loses the most people. After that, Resume does.",
    ],
    [{ Name: 1, Resume: 8 }, "Resume loses the most people."],
    [
      { Name: 9, Email: 3, Resume: 3 },
      "The first question loses the most people.",
    ],
    [
      { Name: 1, Email: 4, Resume: 4 },
      "Email and Resume lose the most people.",
    ],
    [
      { Name: 2, Email: 2, Resume: 2 },
      "People leave at different questions. No single one stands out.",
    ],
  ])("describes %j", (counts, expected) => {
    expect(describeDropOff(questions(counts))).toBe(expected);
  });
});

describe("filterAnswers", () => {
  const answers = [
    { value: "José García", personName: null },
    { value: "西村数人", personName: "Kazuto" },
    { value: "ada@example.com", personName: "Ada Lovelace" },
  ];
  const search = (term: string) =>
    filterAnswers(answers, term, (value) => value).map(({ value }) => value);

  it.each([
    ["", 3],
    ["  ", 3],
    ["nothing", 0],
  ])("returns the expected number of answers for %j", (term, count) => {
    expect(search(term)).toHaveLength(count);
  });

  it("ignores case, accents and surrounding spaces", () => {
    expect(search(" jose GARCIA ")).toEqual(["José García"]);
  });

  it("finds text in any script and the respondent's name", () => {
    expect(search("数人")).toEqual(["西村数人"]);
    expect(search("lovelace")).toEqual(["ada@example.com"]);
  });
});

describe("groupDates", () => {
  it("groups close dates by day and keeps empty days", () => {
    const result = groupDates([localDay(2027, 1, 5), localDay(2027, 1, 2)]);

    expect(result?.groups).toEqual([
      { label: "Jan 2", count: 1 },
      { label: "Jan 3", count: 0 },
      { label: "Jan 4", count: 0 },
      { label: "Jan 5", count: 1 },
    ]);
    expect(result?.earliest.toISOString()).toBe(localDay(2027, 1, 2));
  });

  it("groups by month and names the year when dates cross one", () => {
    const labels = (values: string[]) =>
      groupDates(values)?.groups.map(({ label }) => label);

    expect(labels([localDay(2027, 1, 31), localDay(2027, 3, 1)])).toEqual([
      "Jan",
      "Feb",
      "Mar",
    ]);
    expect(labels([localDay(2026, 12, 1), localDay(2027, 1, 20)])).toEqual([
      "Dec 2026",
      "Jan 2027",
    ]);
  });

  it("falls back to years and decades for long ranges", () => {
    const labels = (from: number, to: number) =>
      groupDates([localDay(from, 5, 5), localDay(to, 5, 5)])?.groups.map(
        ({ label }) => label,
      );

    expect(labels(2020, 2022)).toEqual(["2020", "2021", "2022"]);
    expect(labels(1985, 2004)).toEqual(["1980s", "1990s", "2000s"]);
  });

  it("returns null without dates", () => {
    expect(groupDates([])).toBeNull();
  });
});

describe("getFunnelSteps", () => {
  const counts = {
    respondentCount: 1646,
    leftWithoutAnswerCount: 725,
    finishedCount: 301,
  };

  it("counts each step and who was lost before it", () => {
    const steps = getFunnelSteps({ ...counts, hasFewRespondents: false });

    expect(steps.map(({ count, note }) => [count, note])).toEqual([
      [1646, "opened the form"],
      [921, "56% of all, 725 left before this"],
      [301, "18% of all, 620 left before this"],
    ]);
    expect(steps.map(({ share }) => Math.round(share * 100))).toEqual([
      100, 56, 18,
    ]);
  });

  it("has no percentages for a handful of people", () => {
    const steps = getFunnelSteps({
      respondentCount: 5,
      leftWithoutAnswerCount: 1,
      finishedCount: 2,
      hasFewRespondents: true,
    });

    expect(steps.map(({ note }) => note).join()).not.toContain("%");
  });

  it("is empty without people", () => {
    const steps = getFunnelSteps({
      respondentCount: 0,
      leftWithoutAnswerCount: 0,
      finishedCount: 0,
      hasFewRespondents: false,
    });

    expect(steps.map(({ share }) => share)).toEqual([0, 0, 0]);
  });
});

describe("arrangeQuestions", () => {
  const ask = (
    fieldName: string,
    summary: QuestionAnalytics["summary"],
    values: string[] = [],
    isRemoved = false,
  ) => ({
    fieldName,
    summary,
    isRemoved,
    latestAnswers: values.map((value) => ({
      conversationId: value,
      personName: null,
      startedAt: new Date(0),
      value,
    })),
  });
  const text = { type: "text", isParagraph: false } as const;
  const rating = {
    type: "rating",
    average: 4,
    maxRating: 5,
    distribution: [],
  } as const satisfies QuestionAnalytics["summary"];
  const arrange = (
    questions: ReturnType<typeof ask>[],
    hasExtraCard = false,
  ) => {
    const { cards, isExtraCardWide } = arrangeQuestions(
      questions,
      hasExtraCard,
    );
    return {
      cards: cards.map(
        ({ question, isWide, isCompact }) =>
          `${question.fieldName}${isWide ? " wide" : ""}${isCompact ? " compact" : ""}`,
      ),
      isExtraCardWide,
    };
  };
  const name = ask("Name", text, ["Asha Patel"]);
  const email = ask("Email", text, ["asha@example.com"]);
  const feedback = ask("Feedback", text, [
    "The form is easy, but loading was slow on my phone.",
  ]);

  it("puts charts first, then long texts, short texts and removed ones", () => {
    const old = ask("Old rating", rating, [], true);

    expect(
      arrange([name, old, email, feedback, ask("Rating", rating)]).cards,
    ).toEqual([
      "Rating wide",
      "Feedback wide",
      "Name compact",
      "Email compact",
      "Old rating wide",
    ]);
  });

  it("leaves no empty place beside a card", () => {
    expect(arrange([name], true)).toEqual({
      cards: ["Name compact"],
      isExtraCardWide: false,
    });
    expect(arrange([name, email], true).isExtraCardWide).toBe(true);
    expect(arrange([name]).cards).toEqual(["Name wide compact"]);
  });

  it("treats a group with only old text answers as short text", () => {
    const group = (totalEntries: number) =>
      ask("Contacts", { type: "group", totalEntries, distribution: [] }, [
        "Asha",
      ]);

    expect(arrange([group(0), ask("Rating", rating)]).cards).toEqual([
      "Rating",
      "Contacts compact",
    ]);
    expect(arrange([name, group(2)]).cards[0]).toBe("Contacts wide");
  });
});
