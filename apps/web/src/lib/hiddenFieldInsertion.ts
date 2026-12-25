import { findHiddenFieldPlaceholders } from "@convoform/db/src/schema/forms/hiddenFieldPlaceholders";

export type HiddenFieldQuery = {
  /** Index of the opening `{{`. */
  start: number;
  /** Lowercase text typed after `{{`. */
  query: string;
};

/** The unfinished placeholder name at the cursor, if one is being typed. */
export function getHiddenFieldQuery(
  text: string,
  caret: number,
): HiddenFieldQuery | null {
  const match = /\{\{([^{}|\n]*)$/.exec(text.slice(0, caret));
  if (!match) {
    return null;
  }
  return { start: match.index, query: (match[1] ?? "").trim().toLowerCase() };
}

/** Hidden fields for a typed query: prefix matches first, then the rest. */
export function filterHiddenFields(
  hiddenFields: readonly string[],
  query: string,
): string[] {
  const matches = hiddenFields.filter((name) => name.includes(query));
  return [
    ...matches.filter((name) => name.startsWith(query)),
    ...matches.filter((name) => !name.startsWith(query)),
  ];
}

/**
 * Inserts `{{name}}` over the selection. Returns the new text and cursor, plus
 * the replaced range so the editor can apply it as one undoable edit.
 * An unfinished `{{` at the cursor is completed, a placeholder whose name is
 * being edited keeps its fallback, and placeholders are never nested.
 */
export function insertHiddenField(
  text: string,
  selection: { start: number; end: number },
  name: string,
): {
  text: string;
  caret: number;
  start: number;
  end: number;
  inserted: string;
} {
  let { start, end } = selection;
  let fallback = "";

  if (start === end) {
    const query = getHiddenFieldQuery(text, start);
    if (query) {
      const rest = /^[^{}|\n]*(\|[^{}]*)?\}\}/.exec(text.slice(end));
      start = query.start;
      end += rest?.[0].length ?? 0;
      fallback = rest?.[1] ?? "";
    } else {
      const enclosing = findHiddenFieldPlaceholders(text).find(
        (placeholder) => placeholder.start < start && start < placeholder.end,
      );
      if (enclosing) {
        start = enclosing.end;
        end = enclosing.end;
      }
    }
  }

  const inserted = `{{${name}${fallback}}}`;
  return {
    text: text.slice(0, start) + inserted + text.slice(end),
    caret: start + inserted.length,
    start,
    end,
    inserted,
  };
}
