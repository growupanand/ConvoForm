import {
  FEW_RESPONDENTS_LIMIT,
  isConversationInProgress,
} from "@convoform/common";
import type { FieldConfiguration } from "@convoform/db/src/schema";
import { getRepeatableGroupResponseEntries } from "@convoform/db/src/schema/formFields/repeatableGroup";
import { type ChoiceAnswer, summarizeChoiceAnswers } from "./choiceAnswers";
import { getNumberStats, getQuantile } from "./numberStats";
import type {
  AnalyticsConversation,
  AnalyticsField,
  AnalyticsFile,
  FormAnalytics,
  LatestAnswer,
  PersonProgress,
  QuestionAnalytics,
  QuestionSummary,
} from "./types";

const MAX_LATEST_ANSWERS = 10;
const EXPIRING_SOON_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_RATING = 5;
/** The name a conversation keeps until the respondent finishes the form. */
const UNNAMED_CONVERSATION = "New Conversation";

type Answer = LatestAnswer & { configuration: FieldConfiguration };

type Question = {
  id: string;
  fieldName: string;
  configuration: FieldConfiguration;
  isRemoved: boolean;
  answers: Answer[];
  leftHereCount: number;
  followUpCount: number;
};

type BuildFormAnalyticsInput = {
  /** Fields of the published form, in form order. */
  fields: AnalyticsField[];
  /** Newest first, without owner previews. */
  conversations: AnalyticsConversation[];
  files?: AnalyticsFile[];
  now?: number;
};

export function buildFormAnalytics({
  fields,
  conversations,
  files = [],
  now = Date.now(),
}: BuildFormAnalyticsInput): FormAnalytics {
  const questions = createQuestionList(fields);
  const people: PersonProgress[] = [];
  const finishTimes: number[] = [];
  let leftWithoutAnswerCount = 0;
  let leftAfterLastQuestionCount = 0;

  const respondents = conversations.filter(
    (conversation) => !isConversationInProgress(conversation, now),
  );

  respondents.forEach((conversation, index) => {
    const isFinished = conversation.finishedAt !== null;
    const personName = getPersonName(conversation, respondents.length - index);
    const steps = conversation.formFieldResponses.map((response) => ({
      response,
      question: questions.findOrAdd(response),
    }));
    const answeredQuestionIds = new Set<string>();

    for (const { response, question } of steps) {
      if (!response.fieldValue || answeredQuestionIds.has(question.id)) {
        continue;
      }
      answeredQuestionIds.add(question.id);
      question.answers.push({
        conversationId: conversation.id,
        personName,
        startedAt: conversation.createdAt,
        value: response.fieldValue,
        configuration: response.fieldConfiguration,
      });
    }

    for (const step of getStepsWithFollowUp(conversation)) {
      const question = steps[step]?.question;
      if (question) question.followUpCount += 1;
    }

    let leftAtQuestionId: string | null = null;
    if (conversation.finishedAt) {
      finishTimes.push(
        conversation.finishedAt.getTime() - conversation.createdAt.getTime(),
      );
    } else {
      const unanswered = steps.filter(({ response }) => !response.fieldValue);
      const leftAt =
        unanswered.find(
          ({ response }) =>
            response.id !== undefined &&
            response.id === conversation.currentFieldId,
        ) ?? unanswered[0];

      if (leftAt) {
        leftAt.question.leftHereCount += 1;
        leftAtQuestionId = leftAt.question.id;
      } else if (answeredQuestionIds.size > 0) {
        leftAfterLastQuestionCount += 1;
      }
      if (answeredQuestionIds.size === 0) leftWithoutAnswerCount += 1;
    }

    people.push({
      conversationId: conversation.id,
      name: personName,
      startedAt: conversation.createdAt,
      isFinished,
      answeredQuestionIds: [...answeredQuestionIds],
      leftAtQuestionId,
    });
  });

  const filesById = new Map(files.map((file) => [file.id, file]));

  return {
    respondentCount: respondents.length,
    finishedCount: finishTimes.length,
    liveCount: conversations.length - respondents.length,
    leftWithoutAnswerCount,
    leftAfterLastQuestionCount,
    // The median, because one person who comes back days later would move an
    // average by hours.
    medianFinishTimeMs:
      finishTimes.length > 0
        ? Math.round(
            getQuantile(
              finishTimes.sort((a, b) => a - b),
              0.5,
            ),
          )
        : null,
    mostAnswersByOnePerson: Math.max(
      0,
      ...people.map((person) => person.answeredQuestionIds.length),
    ),
    lastStartedAt: respondents[0]?.createdAt ?? null,
    questions: questions
      .list()
      .map((question) => toQuestionAnalytics(question, filesById, now)),
    people: respondents.length < FEW_RESPONDENTS_LIMIT ? people : null,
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
    findOrAdd(
      response: AnalyticsConversation["formFieldResponses"][number],
    ): Question {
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
        // The oldest rows have no configuration either.
        configuration: response.fieldConfiguration ?? {
          inputType: "text",
          inputConfiguration: {},
        },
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

function getPersonName(conversation: AnalyticsConversation, number: number) {
  const name = conversation.name.trim();
  return name && name !== UNNAMED_CONVERSATION ? name : `Response ${number}`;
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
  filesById: Map<string, AnalyticsFile>,
  now: number,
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
      .slice(0, MAX_LATEST_ANSWERS)
      .map(({ configuration: _configuration, ...answer }) => answer),
    summary: summarizeAnswers(question, filesById, now),
  };
}

function summarizeAnswers(
  { configuration, answers }: Question,
  filesById: Map<string, AnalyticsFile>,
  now: number,
): QuestionSummary {
  switch (configuration.inputType) {
    case "multipleChoice":
      return summarizeChoiceAnswers(
        configuration.inputConfiguration,
        answers.map(
          ({ value, configuration: answered }): ChoiceAnswer =>
            answered?.inputType === "multipleChoice"
              ? {
                  value,
                  options: answered.inputConfiguration.options,
                  allowMultiple:
                    answered.inputConfiguration.allowMultiple ?? false,
                }
              : // The question had another type when this person answered.
                { value, options: [], allowMultiple: false },
        ),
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

function getNumericValues(answers: Answer[]): number[] {
  return answers
    .filter(({ value }) => value.trim() !== "")
    .map(({ value }) => Number(value))
    .filter(Number.isFinite);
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
