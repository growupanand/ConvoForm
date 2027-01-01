/**
 * Below this many respondents a form's analytics show plain counts instead of
 * percentages, which say little about a handful of people.
 */
export const FEW_RESPONDENTS_LIMIT = 30;

/** Below this many answers a question lists them instead of charting them. */
export const MIN_ANSWERS_FOR_CHART = 5;

/**
 * From this many respondents on, a form's analytics have a date filter and
 * charts over time. Counts all responses ever, so the choice of a period never
 * changes what the page consists of.
 */
export const MIN_RESPONDENTS_FOR_TIMELINE = 10;
