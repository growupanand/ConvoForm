import {
  FEW_RESPONDENTS_LIMIT,
  isConversationInProgress,
} from "@convoform/common";
import type { FieldConfiguration } from "@convoform/db/src/schema";
import { getRepeatableGroupResponseEntries } from "@convoform/db/src/schema/formFields/repeatableGroup";
import { toDayString } from "../calendarDays";
import {
  type ChoiceAnswer,
  countChoiceOptions,
  getOtherAnswer,
} from "./choiceAnswers";
import { countLeads, hasLeadTemperature } from "./leads";
import { getNumberStats, getQuantile } from "./numberStats";
import { resolvePeriod } from "./period";
import { type NormalizedResponse, normalizeResponse } from "./storedResponse";
import { buildTimeline } from "./timeline";
import type {
  AnalyticsConversation,
  AnalyticsField,
  AnalyticsFile,
  AnalyticsPeriod,
  FormAnalytics,
  PeriodTotals,
  PublishedVersion,
  QuestionAnalytics,
  QuestionAnswer,
  QuestionSummary,
  Respondent,
} from "./types";

/** Answers sent with the page. Forms with few respondents send all of them. */
const MAX_LATEST_ANSWERS = 10;
const EXPIRING_SOON_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_RATING = 5;
const DEFAULT_OTHER_LABEL = "Other answers";
/** The name a conversation keeps until the respondent finishes the form. */
const UNNAMED_CONVERSATION = "New Conversation";

type Answer = QuestionAnswer & { configuration: FieldConfiguration };

type ChoiceConfig = Extract<
  FieldConfiguration,
  { inputType: "multipleChoice" }
>["inputConfiguration"];

type Question = {
  id: string;
  fieldName: string;
  configuration: FieldConfiguration;
  isRemoved: boolean;
  answers: Answer[];
  leftHereCount: number;
  followUpCount: number;
};

type SummaryContext = {
  filesById: Map<string, AnalyticsFile>;
  now: number;
  maxLatestAnswers: number;
};

type BuildFormAnalyticsInput = {
  /** Fields of the published form, in form order. */
  fields: AnalyticsField[];
  /** Newest first, without owner previews. */
  conversations: AnalyticsConversation[];
  files?: AnalyticsFile[];
  /** Every response, in UTC, unless told otherwise. */
  period?: AnalyticsPeriod;
  now?: number;
};

const ALL_TIME: AnalyticsPeriod = { range: "all", timeZone: "UTC" };

export function buildFormAnalytics({
  fields,
  conversations,
  files = [],
  versions = [],
  period = ALL_TIME,
  now = Date.now(),
}: BuildFormAnalyticsInput & {
  versions?: PublishedVersion[];
}): FormAnalytics {
  const resolvedPeriod = resolvePeriod(period, now);
  const respondents = conversations.filter(
    (conversation) => !isConversationInProgress(conversation, now),
  );
  const inPeriod = respondents.filter(resolvedPeriod.includes);
  const { questions, finishTimes, people, ...totals } = collectResponses({
    fields,
    respondents: inPeriod,
  });
  const filesById = new Map(files.map((file) => [file.id, file]));
  const publishedIds = new Set(
    questions.filter(({ isRemoved }) => !isRemoved).map(({ id }) => id),
  );
  // All time, so that another period never swaps one section for another.
  const hasFewRespondents = respondents.length < FEW_RESPONDENTS_LIMIT;
  const maxLatestAnswers = hasFewRespondents
    ? Number.POSITIVE_INFINITY
    : MAX_LATEST_ANSWERS;

  return {
    ...totals,
    range: period.range,
    since:
      resolvedPeriod.firstDay === null
        ? null
        : toDayString(resolvedPeriod.firstDay),
    allTimeRespondentCount: respondents.length,
    liveCount: conversations.length - respondents.length,
    timeline: buildTimeline(people, versions, resolvedPeriod),
    leads: respondents.some(hasLeadTemperature) ? countLeads(inPeriod) : null,
    previous:
      resolvedPeriod.firstDay === null
        ? null
        : getTotals(fields, respondents.filter(resolvedPeriod.includesBefore)),
    finishedCount: finishTimes.length,
    medianFinishTimeMs: getMedian(finishTimes),
    mostAnswersByOnePerson: Math.max(
      0,
      ...people.map(
        (person) =>
          person.answeredQuestionIds.filter((id) => publishedIds.has(id))
            .length,
      ),
    ),
    lastStartedAt: people[0]?.startedAt ?? null,
    questions: questions.map((question) =>
      toQuestionAnalytics(question, { filesById, now, maxLatestAnswers }),
    ),
    hasFewRespondents,
  };
}

function getTotals(
  fields: AnalyticsField[],
  respondents: AnalyticsConversation[],
): PeriodTotals {
  const { respondentCount, leftWithoutAnswerCount, finishTimes } =
    collectResponses({ fields, respondents });

  return {
    respondentCount,
    leftWithoutAnswerCount,
    finishedCount: finishTimes.length,
    medianFinishTimeMs: getMedian(finishTimes),
  };
}

/**
 * The median, because one person who comes back days later would move an
 * average by hours.
 */
function getMedian(times: number[]): number | null {
  return times.length > 0
    ? Math.round(
        getQuantile(
          times.toSorted((a, b) => a - b),
          0.5,
        ),
      )
    : null;
}

/**
 * Every answer to one question, newest first. For a multiple choice question
 * only the answers people typed themselves, because the options are counted.
 */
export function buildQuestionAnswers(
  {
    fields,
    conversations,
    period = ALL_TIME,
    now = Date.now(),
  }: Omit<BuildFormAnalyticsInput, "files">,
  questionId: string,
): QuestionAnswer[] {
  const { includes } = resolvePeriod(period, now);
  const respondents = conversations.filter(
    (conversation) =>
      !isConversationInProgress(conversation, now) && includes(conversation),
  );
  const question = collectResponses({ fields, respondents }).questions.find(
    ({ id }) => id === questionId,
  );
  return question ? getListedAnswers(question) : [];
}

function collectResponses({
  fields,
  respondents,
}: {
  fields: AnalyticsField[];
  /** Newest first, without people who are still filling in the form. */
  respondents: AnalyticsConversation[];
}) {
  const questions = createQuestionList(fields);
  const people: Respondent[] = [];
  const finishTimes: number[] = [];
  let leftWithoutAnswerCount = 0;
  let leftAfterLastQuestionCount = 0;

  for (const conversation of respondents) {
    const personName = getPersonName(conversation);
    const steps = conversation.formFieldResponses
      .map(normalizeResponse)
      .map((response) => ({
        response,
        question: questions.findOrAdd(response),
      }));
    const answeredQuestionIds = new Set<string>();

    for (const { response, question } of steps) {
      if (response.answer === null || answeredQuestionIds.has(question.id)) {
        continue;
      }
      answeredQuestionIds.add(question.id);
      question.answers.push({
        conversationId: conversation.id,
        personName,
        startedAt: conversation.createdAt,
        value: response.answer,
        configuration: response.configuration,
      });
    }

    for (const step of getStepsWithFollowUp(conversation)) {
      const question = steps[step]?.question;
      if (question) question.followUpCount += 1;
    }

    if (conversation.finishedAt) {
      finishTimes.push(
        conversation.finishedAt.getTime() - conversation.createdAt.getTime(),
      );
    } else {
      const unanswered = steps.filter(
        ({ response }) => response.answer === null,
      );
      const leftAt =
        unanswered.find(
          ({ response }) =>
            response.id !== undefined &&
            response.id === conversation.currentFieldId,
        ) ?? unanswered[0];

      if (leftAt) {
        leftAt.question.leftHereCount += 1;
      } else if (answeredQuestionIds.size > 0) {
        leftAfterLastQuestionCount += 1;
      }
      if (answeredQuestionIds.size === 0) leftWithoutAnswerCount += 1;
    }

    people.push({
      startedAt: conversation.createdAt,
      isFinished: conversation.finishedAt !== null,
      answeredQuestionIds: [...answeredQuestionIds],
    });
  }

  return {
    questions: questions.list(),
    people,
    finishTimes,
    respondentCount: respondents.length,
    leftWithoutAnswerCount,
    leftAfterLastQuestionCount,
  };
}

/**
 * Published questions in form order, followed by removed ones that older
 * responses still refer to.
 */
function createQuestionList(fields: AnalyticsField[]) {
  const questions = new Map<string, Question>(
    fields.map((field) => [
      field.id,
      {
        id: field.id,
        fieldName: field.fieldName,
        configuration: field.fieldConfiguration,
        isRemoved: false,
        answers: [],
        leftHereCount: 0,
        followUpCount: 0,
      },
    ]),
  );

  return {
    findOrAdd(response: NormalizedResponse): Question {
      // Match by id so a renamed question stays one question. Only rows from
      // before ids were stored fall back to the name.
      const existing = response.id
        ? questions.get(response.id)
        : [...questions.values()].find(
            (question) => question.fieldName === response.fieldName,
          );
      if (existing) return existing;

      const added: Question = {
        id: response.id ?? `name:${response.fieldName}`,
        fieldName: response.fieldName,
        configuration: response.configuration,
        isRemoved: true,
        answers: [],
        leftHereCount: 0,
        followUpCount: 0,
      };
      questions.set(added.id, added);
      return added;
    },
    list() {
      return [...questions.values()].filter(
        (question) =>
          !question.isRemoved ||
          question.answers.length > 0 ||
          question.leftHereCount > 0,
      );
    },
  };
}

function getPersonName(conversation: AnalyticsConversation): string | null {
  const name = conversation.name.trim();
  return name && name !== UNNAMED_CONVERSATION ? name : null;
}

/**
 * Questions are asked in order and every accepted reply moves to the next one,
 * so counting accepted replies tells which question a rejected one was for.
 */
function getStepsWithFollowUp(
  conversation: AnalyticsConversation,
): Set<number> {
  const steps = new Set<number>();
  let step = 0;

  for (const neededFollowUp of conversation.replyNeededFollowUp ?? []) {
    if (neededFollowUp) {
      steps.add(step);
    } else {
      step += 1;
    }
  }

  return steps;
}

function toQuestionAnalytics(
  question: Question,
  context: SummaryContext,
): QuestionAnalytics {
  return {
    id: question.id,
    fieldName: question.fieldName,
    inputType: question.configuration.inputType,
    isRemoved: question.isRemoved,
    answeredCount: question.answers.length,
    leftHereCount: question.leftHereCount,
    followUpCount: question.followUpCount,
    latestAnswers: question.answers
      .slice(0, context.maxLatestAnswers)
      .map(toQuestionAnswer),
    summary: summarizeAnswers(question, context),
  };
}

function summarizeAnswers(
  { configuration, answers }: Question,
  { filesById, now, maxLatestAnswers }: SummaryContext,
): QuestionSummary {
  switch (configuration.inputType) {
    case "multipleChoice":
      return summarizeChoices(
        configuration.inputConfiguration,
        answers,
        maxLatestAnswers,
      );
    case "number":
      return {
        type: "number",
        prefix: configuration.inputConfiguration.prefix,
        suffix: configuration.inputConfiguration.suffix,
        stats: getNumberStats(getNumericValues(answers)),
      };
    case "datePicker":
      return {
        type: "date",
        includeTime: configuration.inputConfiguration.includeTime ?? false,
        values: answers
          .map(({ value }) => value)
          .filter((value) => !Number.isNaN(new Date(value).getTime())),
      };
    case "rating":
      return summarizeRatings(configuration.inputConfiguration, answers);
    case "fileUpload":
      return summarizeFiles(answers, filesById, now);
    case "repeatableGroup":
      return summarizeGroups(answers);
    case "photo":
    case "video":
      return { type: "media", kind: configuration.inputType };
    case "text":
      return {
        type: "text",
        isParagraph: configuration.inputConfiguration.isParagraph ?? false,
      };
  }
}

function toQuestionAnswer({
  configuration: _configuration,
  ...answer
}: Answer): QuestionAnswer {
  return answer;
}

function getListedAnswers({
  configuration,
  answers,
}: Question): QuestionAnswer[] {
  return configuration.inputType === "multipleChoice"
    ? getOtherAnswers(configuration.inputConfiguration, answers)
    : answers.map(toQuestionAnswer);
}

function summarizeChoices(
  config: ChoiceConfig,
  answers: Answer[],
  maxLatestAnswers: number,
): QuestionSummary {
  const otherAnswers = getOtherAnswers(config, answers);
  const otherLabel = config.options.find((option) => option.isOther)?.value;

  return {
    type: "choice",
    allowMultiple: config.allowMultiple ?? false,
    options: countChoiceOptions(
      config.options,
      answers.map((answer) => toChoiceAnswer(config, answer)),
    ),
    other:
      otherLabel || otherAnswers.length > 0
        ? {
            label: otherLabel ?? DEFAULT_OTHER_LABEL,
            count: otherAnswers.length,
            latest: otherAnswers.slice(0, maxLatestAnswers),
          }
        : null,
  };
}

function getOtherAnswers(
  config: ChoiceConfig,
  answers: Answer[],
): QuestionAnswer[] {
  return answers.flatMap((answer) => {
    const value = getOtherAnswer(toChoiceAnswer(config, answer));
    return value === null ? [] : [{ ...toQuestionAnswer(answer), value }];
  });
}

function toChoiceAnswer(
  config: ChoiceConfig,
  { value, configuration }: Answer,
): ChoiceAnswer {
  // Without options of their own (the question was of another type, or the row
  // predates field types), compare with today's options.
  const { options, allowMultiple = false } =
    configuration.inputType === "multipleChoice"
      ? configuration.inputConfiguration
      : config;
  return { value, options, allowMultiple };
}

function getNumericValues(answers: Answer[]): number[] {
  return answers.map(({ value }) => Number(value)).filter(Number.isFinite);
}

function summarizeRatings(
  config: Extract<
    FieldConfiguration,
    { inputType: "rating" }
  >["inputConfiguration"],
  answers: Answer[],
): QuestionSummary {
  const ratings = getNumericValues(answers).filter(
    (rating) => Number.isInteger(rating) && rating > 0,
  );
  // An older version may have allowed a higher rating than today's.
  const maxRating = Math.max(
    config.maxRating ?? DEFAULT_MAX_RATING,
    ...ratings,
  );

  return {
    type: "rating",
    average:
      ratings.length > 0
        ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
        : null,
    maxRating,
    lowLabel: config.lowLabel,
    highLabel: config.highLabel,
    distribution: Array.from({ length: maxRating }, (_, index) => ({
      rating: index + 1,
      count: ratings.filter((rating) => rating === index + 1).length,
    })),
  };
}

function summarizeFiles(
  answers: Answer[],
  filesById: Map<string, AnalyticsFile>,
  now: number,
): QuestionSummary {
  const fileTypes = new Map<string, number>();
  let expiringSoonCount = 0;
  let unavailableCount = 0;

  for (const { value } of answers) {
    const file = filesById.get(value);
    const msLeft = file?.expiresAt
      ? file.expiresAt.getTime() - now
      : Number.POSITIVE_INFINITY;

    if (!file || file.isDeleted || msLeft <= 0) {
      unavailableCount += 1;
    } else if (msLeft <= EXPIRING_SOON_MS) {
      expiringSoonCount += 1;
    }

    if (file) {
      const label = getFileTypeLabel(file.mimeType);
      fileTypes.set(label, (fileTypes.get(label) ?? 0) + 1);
    }
  }

  return {
    type: "file",
    fileTypes: [...fileTypes]
      .map(([label, count]) => ({ label, count }))
      .sort((first, second) => second.count - first.count),
    expiringSoonCount,
    unavailableCount,
  };
}

function getFileTypeLabel(mimeType: string) {
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return "JPG";
  return (mimeType.split("/").pop() ?? mimeType).toUpperCase();
}

function summarizeGroups(answers: Answer[]): QuestionSummary {
  const sizes = answers
    .map(
      ({ value, configuration }) =>
        getRepeatableGroupResponseEntries(value, configuration)?.length ?? 0,
    )
    .filter((size) => size > 0);
  const largest = Math.max(0, ...sizes);

  return {
    type: "group",
    totalEntries: sizes.reduce((sum, size) => sum + size, 0),
    distribution: Array.from({ length: largest }, (_, index) => ({
      entries: index + 1,
      count: sizes.filter((size) => size === index + 1).length,
    })),
  };
}
