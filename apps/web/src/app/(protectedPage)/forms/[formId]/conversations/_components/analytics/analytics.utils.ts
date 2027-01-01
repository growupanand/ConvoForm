import type {
  FormAnalytics,
  QuestionAnalytics,
  QuestionAnswer,
} from "@convoform/api";

export function pluralize(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

export function getPercentage(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

type FunnelStep = {
  label: string;
  count: number;
  /** Part of everyone who started, from 0 to 1. */
  share: number;
  /** How many were lost since the step before. */
  note: string;
};

/** From everyone who started to those who finished. */
export function getFunnelSteps({
  respondentCount,
  leftWithoutAnswerCount,
  finishedCount,
  hasFewRespondents,
}: Pick<
  FormAnalytics,
  | "respondentCount"
  | "leftWithoutAnswerCount"
  | "finishedCount"
  | "hasFewRespondents"
>): FunnelStep[] {
  const answeredCount = respondentCount - leftWithoutAnswerCount;
  const getShare = (count: number) =>
    respondentCount > 0 ? count / respondentCount : 0;
  // Percentages of a handful of people would only mislead.
  const describe = (count: number, lostCount: number) =>
    hasFewRespondents
      ? `${lostCount} left before this`
      : `${getPercentage(count, respondentCount)}% of all, ${lostCount} left before this`;

  return [
    {
      label: "Started",
      count: respondentCount,
      share: getShare(respondentCount),
      note: "opened the form",
    },
    {
      label: "Answered a question",
      count: answeredCount,
      share: getShare(answeredCount),
      note: describe(answeredCount, leftWithoutAnswerCount),
    },
    {
      label: "Finished",
      count: finishedCount,
      share: getShare(finishedCount),
      note: describe(finishedCount, answeredCount - finishedCount),
    },
  ];
}

/** Id of a question's answer card, so other sections can link to it. */
export function getQuestionAnchor(questionId: string) {
  return `question-${encodeURIComponent(questionId)}`;
}

/** Above this a text answer is something to read, not a name or an email. */
const MAX_SHORT_TEXT_LENGTH = 40;

type ArrangedQuestion = Pick<
  QuestionAnalytics,
  "isRemoved" | "summary" | "latestAnswers"
>;

function isShortText({ summary, latestAnswers }: ArrangedQuestion) {
  const isText =
    summary.type === "text"
      ? !summary.isParagraph
      : // A question that became a group, with only its old text answers.
        summary.type === "group" && summary.totalEntries === 0;
  if (!isText) return false;
  const totalLength = latestAnswers.reduce(
    (sum, { value }) => sum + value.length,
    0,
  );
  return totalLength <= latestAnswers.length * MAX_SHORT_TEXT_LENGTH;
}

/** Charts first, then things to read, then short texts such as names. */
function getRank(question: ArrangedQuestion) {
  if (question.isRemoved) return 3;
  if (isShortText(question)) return 2;
  return ["text", "file", "media"].includes(question.summary.type) ? 1 : 0;
}

/**
 * Puts the answers that say the most first, and fills a grid of two columns.
 * `hasExtraCard` keeps a place for one more card at the end.
 */
export function arrangeQuestions<TQuestion extends ArrangedQuestion>(
  questions: TQuestion[],
  hasExtraCard: boolean,
) {
  const cards = questions
    .map((question) => {
      const isCompact = isShortText(question);
      return {
        question,
        isCompact,
        isWide:
          !isCompact &&
          (question.summary.type === "group" ||
            question.summary.type === "text"),
      };
    })
    .sort(
      (first, second) => getRank(first.question) - getRank(second.question),
    );

  // The card that is alone in its row, if any, until another one joins it.
  let alone: (typeof cards)[number] | null = null;
  for (const card of cards) {
    if (card.isWide) {
      if (alone) alone.isWide = true;
      alone = null;
    } else {
      alone = alone ? null : card;
    }
  }
  if (alone && !hasExtraCard) alone.isWide = true;

  return { cards, isExtraCardWide: alone === null };
}

/** Ignores case and accents, so "jose" finds "José". */
export function toSearchable(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Answers whose text or respondent name contains the search. */
export function filterAnswers<
  TAnswer extends Pick<QuestionAnswer, "value" | "personName">,
>(
  answers: TAnswer[],
  search: string,
  getSearchText: (value: string) => string,
): TAnswer[] {
  const term = toSearchable(search.trim());
  if (!term) return answers;

  return answers.filter(
    ({ value, personName }) =>
      toSearchable(getSearchText(value)).includes(term) ||
      toSearchable(personName ?? "").includes(term),
  );
}

/** One plain sentence or two about where most people leave. */
export function describeDropOff(
  questions: Pick<QuestionAnalytics, "fieldName" | "leftHereCount">[],
): string {
  const ranked = questions
    .map((question, index) => ({ ...question, isFirst: index === 0 }))
    .filter((question) => question.leftHereCount > 0)
    .sort((first, second) => second.leftHereCount - first.leftHereCount);
  const [top, second, third] = ranked;

  if (!top) return "Nobody left at a question.";

  if (second && second.leftHereCount === top.leftHereCount) {
    return third && third.leftHereCount === top.leftHereCount
      ? "People leave at different questions. No single one stands out."
      : `${top.fieldName} and ${second.fieldName} lose the most people.`;
  }

  const topSentence = top.isFirst
    ? "The first question loses the most people."
    : `${top.fieldName} loses the most people.`;
  const hasClearSecond =
    second &&
    second.leftHereCount > 1 &&
    second.leftHereCount !== third?.leftHereCount;

  return hasClearSecond
    ? `${topSentence} After that, ${second.fieldName} does.`
    : topSentence;
}

const DATE_UNITS = ["day", "month", "year", "decade"] as const;
type DateUnit = (typeof DATE_UNITS)[number];

const MAX_DATE_GROUPS: Record<DateUnit, number> = {
  day: 14,
  month: 12,
  year: 12,
  decade: Number.POSITIVE_INFINITY,
};

function getUnitStart(date: Date, unit: DateUnit): Date {
  const year = date.getFullYear();
  // setFullYear, because new Date(99, …) means 1999.
  const start = new Date(2000, 0, 1);
  if (unit === "day") {
    start.setFullYear(year, date.getMonth(), date.getDate());
  } else if (unit === "month") {
    start.setFullYear(year, date.getMonth(), 1);
  } else if (unit === "year") {
    start.setFullYear(year, 0, 1);
  } else {
    start.setFullYear(Math.floor(year / 10) * 10, 0, 1);
  }
  return start;
}

function getNextUnit(date: Date, unit: DateUnit): Date {
  const next = new Date(date);
  if (unit === "day") next.setDate(next.getDate() + 1);
  else if (unit === "month") next.setMonth(next.getMonth() + 1);
  else next.setFullYear(next.getFullYear() + (unit === "year" ? 1 : 10));
  return next;
}

function getUnitStarts(earliest: Date, latest: Date, unit: DateUnit) {
  const starts: Date[] = [];
  let current = getUnitStart(earliest, unit);
  while (current <= latest && starts.length <= MAX_DATE_GROUPS[unit]) {
    starts.push(current);
    current = getNextUnit(current, unit);
  }
  return starts;
}

function formatUnit(date: Date, unit: DateUnit, spansYears: boolean) {
  if (unit === "decade") return `${date.getFullYear()}s`;
  if (unit === "year") return String(date.getFullYear());
  return date.toLocaleDateString("en-US", {
    month: "short",
    ...(unit === "day" ? { day: "numeric" } : {}),
    ...(unit === "month" && spansYears ? { year: "numeric" } : {}),
  });
}

/**
 * Counts dates per day, month, year or decade: the smallest unit that keeps the
 * chart readable. Units without answers stay in as zero, so gaps are visible.
 * Uses the viewer's time zone, like every other date in the app.
 */
export function groupDates(values: string[]) {
  const dates = values
    .map((value) => new Date(value))
    .sort((first, second) => first.getTime() - second.getTime());
  const earliest = dates[0];
  const latest = dates[dates.length - 1];
  if (!earliest || !latest) return null;

  const unit =
    DATE_UNITS.find(
      (candidate) =>
        getUnitStarts(earliest, latest, candidate).length <=
        MAX_DATE_GROUPS[candidate],
    ) ?? "decade";
  const spansYears = earliest.getFullYear() !== latest.getFullYear();
  const counts = new Map<number, number>();
  for (const date of dates) {
    const start = getUnitStart(date, unit).getTime();
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }

  return {
    earliest,
    latest,
    groups: getUnitStarts(earliest, latest, unit).map((start) => ({
      label: formatUnit(start, unit, spansYears),
      count: counts.get(start.getTime()) ?? 0,
    })),
  };
}
