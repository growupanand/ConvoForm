import type { MultipleChoiceInputConfigSchema } from "@convoform/db/src/schema";
import { getOptionKey } from "@convoform/db/src/schema/forms/translations";
import type { QuestionSummary } from "./types";

type ChoiceOption = MultipleChoiceInputConfigSchema["options"][number];

export type ChoiceAnswer = {
  value: string;
  /** Options and mode of the form version this person answered. */
  options: ChoiceOption[];
  allowMultiple: boolean;
};

const SEPARATOR = ", ";
const MAX_LATEST_OTHER_ANSWERS = 3;
const DEFAULT_OTHER_LABEL = "Other answers";

function isSameText(first: string, second: string) {
  return first.trim().toLowerCase() === second.trim().toLowerCase();
}

/**
 * Splits a stored answer into the options that were picked.
 *
 * Several picks are stored as one string joined with ", ". An option label can
 * contain that separator itself, so known labels are matched first, longest
 * first, and only unknown text is cut at the next separator.
 */
export function splitChoiceAnswer({
  value,
  options,
  allowMultiple,
}: ChoiceAnswer): { picked: ChoiceOption[]; unknown: string[] } {
  const selectable = options.filter((option) => !option.isOther);
  const exactMatch = selectable.find((option) =>
    isSameText(option.value, value),
  );
  if (exactMatch) return { picked: [exactMatch], unknown: [] };
  if (!allowMultiple) return { picked: [], unknown: [value.trim()] };

  const longestFirst = [...selectable].sort(
    (first, second) => second.value.length - first.value.length,
  );
  const picked = new Set<ChoiceOption>();
  const unknown: string[] = [];
  let rest = value.trim();

  while (rest) {
    const option = longestFirst.find(({ value: label }) => {
      if (!isSameText(rest.slice(0, label.length), label)) return false;
      const after = rest.slice(label.length);
      return after === "" || after.startsWith(SEPARATOR.trim());
    });

    if (option) {
      picked.add(option);
      rest = rest.slice(option.value.length);
    } else {
      const end = rest.indexOf(SEPARATOR.trim());
      const text = (end === -1 ? rest : rest.slice(0, end)).trim();
      if (text) unknown.push(text);
      rest = end === -1 ? "" : rest.slice(end);
    }

    rest = rest.replace(/^,\s*/, "").trim();
  }

  return { picked: [...picked], unknown };
}

/**
 * Counts people per option. Options are joined by their stable id, so a renamed
 * option keeps its older answers. `answers` must be newest first.
 */
export function summarizeChoiceAnswers(
  config: Pick<MultipleChoiceInputConfigSchema, "options" | "allowMultiple">,
  answers: ChoiceAnswer[],
): Extract<QuestionSummary, { type: "choice" }> {
  const counts = new Map(
    config.options
      .filter((option) => !option.isOther)
      .map((option) => [
        getOptionKey(option),
        { label: option.value, count: 0 },
      ]),
  );
  const otherTexts: string[] = [];

  for (const answer of answers) {
    const { picked, unknown } = splitChoiceAnswer(answer);

    for (const option of picked) {
      const key = getOptionKey(option);
      // Options saved before they had ids are only comparable by label.
      const entry =
        counts.get(key) ??
        [...counts.values()].find(({ label }) =>
          isSameText(label, option.value),
        );
      if (entry) {
        entry.count += 1;
      } else {
        counts.set(key, { label: option.value, count: 1 });
      }
    }

    if (unknown.length > 0) otherTexts.push(unknown.join(SEPARATOR));
  }

  const otherLabel = config.options.find((option) => option.isOther)?.value;

  return {
    type: "choice",
    allowMultiple: config.allowMultiple ?? false,
    options: [...counts.values()].sort(
      (first, second) => second.count - first.count,
    ),
    other:
      otherLabel || otherTexts.length > 0
        ? {
            label: otherLabel ?? DEFAULT_OTHER_LABEL,
            count: otherTexts.length,
            latest: otherTexts.slice(0, MAX_LATEST_OTHER_ANSWERS),
          }
        : null,
  };
}
