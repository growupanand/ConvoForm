import type { MultipleChoiceInputConfigSchema } from "@convoform/db/src/schema";
import { getOptionKey } from "@convoform/db/src/schema/forms/translations";

type ChoiceOption = MultipleChoiceInputConfigSchema["options"][number];

export type ChoiceAnswer = {
  value: string;
  /** Options and mode of the form version this person answered. */
  options: ChoiceOption[];
  allowMultiple: boolean;
};

const SEPARATOR = ", ";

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

/** The part of an answer that is not one of the options, or null. */
export function getOtherAnswer(answer: ChoiceAnswer): string | null {
  const { unknown } = splitChoiceAnswer(answer);
  return unknown.length > 0 ? unknown.join(SEPARATOR) : null;
}

/**
 * Counts people per option, most picked first. Options are joined by their
 * stable id, so a renamed option keeps its older answers.
 */
export function countChoiceOptions(
  options: ChoiceOption[],
  answers: ChoiceAnswer[],
): { label: string; count: number }[] {
  const counts = new Map(
    options
      .filter((option) => !option.isOther)
      .map((option) => [
        getOptionKey(option),
        { label: option.value, count: 0 },
      ]),
  );

  for (const option of answers.flatMap(
    (answer) => splitChoiceAnswer(answer).picked,
  )) {
    const key = getOptionKey(option);
    // Options saved before they had ids are only comparable by label.
    const entry =
      counts.get(key) ??
      [...counts.values()].find(({ label }) => isSameText(label, option.value));
    if (entry) {
      entry.count += 1;
    } else {
      counts.set(key, { label: option.value, count: 1 });
    }
  }

  return [...counts.values()].sort(
    (first, second) => second.count - first.count,
  );
}
