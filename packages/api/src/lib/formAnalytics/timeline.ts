import { toDayString } from "../calendarDays";
import type { ResolvedPeriod } from "./period";
import type { PublishedVersion, Respondent, TimelineDay } from "./types";

/** A single day would be a dot instead of a line. */
const MIN_DAYS = 7;

/**
 * Responses per day, oldest first and without gaps. `people` are in any order
 * and already limited to the period.
 */
export function buildTimeline(
  people: Respondent[],
  versions: PublishedVersion[],
  { range, today, firstDay, getDay }: ResolvedPeriod,
): TimelineDay[] {
  const startDays = people.map(({ startedAt }) => getDay(startedAt));
  // Many forms are used once. Their years of silence since then would squeeze
  // the responses into a corner.
  const last =
    range === "all" && startDays.length > 0
      ? startDays.reduce((a, b) => Math.max(a, b))
      : today;
  const first =
    firstDay ?? startDays.reduce((a, b) => Math.min(a, b), last - MIN_DAYS + 1);

  const days = Array.from(
    { length: last - first + 1 },
    (_, index): TimelineDay => ({
      day: toDayString(first + index),
      respondentCount: 0,
      finishedCount: 0,
      leftWithoutAnswerCount: 0,
      publishedVersions: [],
    }),
  );

  people.forEach((person, index) => {
    const day = days[(startDays[index] ?? Number.NaN) - first];
    if (!day) return;
    day.respondentCount += 1;
    if (person.isFinished) {
      day.finishedCount += 1;
    } else if (person.answeredQuestionIds.length === 0) {
      day.leftWithoutAnswerCount += 1;
    }
  });
  for (const { versionNumber, publishedAt } of versions) {
    days[getDay(publishedAt) - first]?.publishedVersions.push(versionNumber);
  }

  return days;
}
