import type {
  Conversation,
  FieldConfiguration,
  FormField,
} from "@convoform/db/src/schema";
import type { StoredResponse } from "./storedResponse";

/** The question list respondents see, in form order. */
export type AnalyticsField = Pick<
  FormField,
  "id" | "fieldName" | "fieldConfiguration"
>;

export type AnalyticsConversation = Pick<
  Conversation,
  | "id"
  | "name"
  | "createdAt"
  | "updatedAt"
  | "finishedAt"
  | "isInProgress"
  | "channelType"
  | "currentFieldId"
> & {
  formFieldResponses: StoredResponse[];
  /**
   * One entry per respondent message, in order: true when the reply was not
   * accepted and the question was asked again.
   */
  replyNeededFollowUp: boolean[] | null;
};

export type AnalyticsFile = {
  id: string;
  mimeType: string;
  expiresAt: Date | null;
  isDeleted: boolean;
};

export type QuestionAnswer = {
  conversationId: string;
  /** Null until the respondent has a name of their own. */
  personName: string | null;
  startedAt: Date;
  value: string;
};

/** `from` and `to` are equal when the bar stands for one exact number. */
export type NumberBin = { from: number; to: number; count: number };

export type QuestionSummary =
  | {
      type: "choice";
      allowMultiple: boolean;
      options: { label: string; count: number }[];
      other: { label: string; count: number; latest: QuestionAnswer[] } | null;
    }
  | {
      type: "number";
      prefix?: string;
      suffix?: string;
      stats: {
        min: number;
        max: number;
        median: number;
        lowerQuartile: number;
        upperQuartile: number;
        bins: NumberBin[];
      } | null;
    }
  | {
      type: "date";
      includeTime: boolean;
      /**
       * Raw ISO values. A picked day is stored as local midnight in UTC, so
       * only the browser can put it in the right day or month.
       */
      values: string[];
    }
  | {
      type: "rating";
      average: number | null;
      maxRating: number;
      lowLabel?: string;
      highLabel?: string;
      distribution: { rating: number; count: number }[];
    }
  | {
      type: "file";
      fileTypes: { label: string; count: number }[];
      expiringSoonCount: number;
      unavailableCount: number;
    }
  | {
      type: "group";
      totalEntries: number;
      distribution: { entries: number; count: number }[];
    }
  /** For text, photo and video the latest answers are the summary. */
  | { type: "text"; isParagraph: boolean }
  | { type: "media"; kind: "photo" | "video" };

export type QuestionAnalytics = {
  id: string;
  fieldName: string;
  inputType: FieldConfiguration["inputType"];
  /** No longer on the published form, but older responses answered it. */
  isRemoved: boolean;
  answeredCount: number;
  leftHereCount: number;
  /** People whose first reply was not accepted, so the form asked again. */
  followUpCount: number;
  latestAnswers: QuestionAnswer[];
  summary: QuestionSummary;
};

export type PersonProgress = {
  conversationId: string;
  name: string;
  startedAt: Date;
  isFinished: boolean;
  answeredQuestionIds: string[];
  leftAtQuestionId: string | null;
};

export type FormAnalytics = {
  /** Finished or left. People still filling in the form are not counted. */
  respondentCount: number;
  finishedCount: number;
  liveCount: number;
  leftWithoutAnswerCount: number;
  /** Answered every question, but the form was never marked as finished. */
  leftAfterLastQuestionCount: number;
  medianFinishTimeMs: number | null;
  /** Counts only questions that are still on the published form. */
  mostAnswersByOnePerson: number;
  lastStartedAt: Date | null;
  questions: QuestionAnalytics[];
  /** Only filled while there are too few respondents for totals to mean much. */
  people: PersonProgress[] | null;
};
