import type {
  Conversation,
  ConversationLabel,
  FieldConfiguration,
  FormField,
  LeadTemperature,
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
  /** The stored label, including unreliable ones that must stay hidden. */
  leadTemperature: ConversationLabel | null;
};

export const ANALYTICS_RANGES = ["30d", "90d", "12m", "all"] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

/** Which responses count. `timeZone` is the viewer's, as an IANA name. */
export type AnalyticsPeriod = { range: AnalyticsRange; timeZone: string };

export type PublishedVersion = { versionNumber: number; publishedAt: Date };

export type TimelineDay = {
  /** Such as "2026-12-31". */
  day: string;
  respondentCount: number;
  finishedCount: number;
  leftWithoutAnswerCount: number;
  /** Form versions that were published on this day. */
  publishedVersions: number[];
};

export type LeadCount = { temperature: LeadTemperature; count: number };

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
      /** People by their number of entries. Skips answers in another format. */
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

export type Respondent = {
  startedAt: Date;
  isFinished: boolean;
  answeredQuestionIds: string[];
};

/** The main numbers of a period, to compare with. */
export type PeriodTotals = {
  respondentCount: number;
  finishedCount: number;
  leftWithoutAnswerCount: number;
  medianFinishTimeMs: number | null;
};

export type FormAnalytics = {
  range: AnalyticsRange;
  /** First day that counts, such as "2026-12-31". Null for all time. */
  since: string | null;
  /** As many days, right before the period. Null for all time. */
  previous: PeriodTotals | null;
  /**
   * Everyone who ever finished or left, whatever the range. Decides what the
   * page shows, so that it stays the same for every range.
   */
  allTimeRespondentCount: number;
  /** One entry per day, oldest first and without gaps. */
  timeline: TimelineDay[];
  /** Hot first. Null if no response of the form ever had this label. */
  leads: LeadCount[] | null;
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
  /** Too few people ever, whatever the range, for percentages to mean much. */
  hasFewRespondents: boolean;
};
