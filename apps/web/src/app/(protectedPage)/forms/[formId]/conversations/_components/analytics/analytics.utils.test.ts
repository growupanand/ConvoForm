import { describe, expect, it } from "bun:test";
import { describeDropOff, filterAnswers, groupDates } from "./analytics.utils";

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
