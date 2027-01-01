import type {
  DashboardBucket,
  DashboardForm,
  DashboardRange,
  DashboardTotals,
} from "@convoform/api";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Up to here a day and month can only mean one date. */
const MAX_DAYS_WITHOUT_YEAR = 330;

/** Null without responses, because 0% would read as "nobody finishes". */
export function getFinishRate({
  startedCount,
  finishedCount,
}: Pick<DashboardTotals, "startedCount" | "finishedCount">) {
  return startedCount > 0
    ? Math.round((finishedCount / startedCount) * 100)
    : null;
}

/** "13 in the 30 days before" under a number. */
export function describeBefore(value: string | null, range: DashboardRange) {
  return value === null
    ? "No earlier responses"
    : `${value} in the ${range} days before`;
}

/** The days are calendar days already, so they must not shift again. */
export function formatDay(day: string) {
  return new Date(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatBucket({
  from,
  to,
}: Pick<DashboardBucket, "from" | "to">) {
  return from === to
    ? formatDay(from)
    : `${formatDay(from)} – ${formatDay(to)}`;
}

/**
 * A name for each form that no other form has. Many forms keep the name "New
 * form", so repeated names get the date they were created, and the time too
 * when that is the same.
 */
export function getFormLabels(
  forms: DashboardForm[],
  now = new Date(),
): Map<string, string> {
  const withDate = ({ name, createdAt }: DashboardForm, hasTime: boolean) => {
    const isRecent =
      now.getTime() - createdAt.getTime() < MAX_DAYS_WITHOUT_YEAR * DAY_MS;
    const date = createdAt.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      ...(isRecent ? {} : { year: "numeric" }),
      ...(hasTime ? { hour: "numeric", minute: "2-digit" } : {}),
    });
    return `${name} (${date})`;
  };
  const count = (labels: string[]) => {
    const counts = new Map<string, number>();
    for (const label of labels) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return counts;
  };
  const names = count(forms.map(({ name }) => name));
  const dated = count(forms.map((form) => withDate(form, false)));
  const isRepeated = (counts: Map<string, number>, label: string) =>
    (counts.get(label) ?? 0) > 1;

  return new Map(
    forms.map((form) => [
      form.id,
      isRepeated(names, form.name)
        ? withDate(form, isRepeated(dated, withDate(form, false)))
        : form.name,
    ]),
  );
}
