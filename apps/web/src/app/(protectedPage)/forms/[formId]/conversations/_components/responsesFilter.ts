import type { Conversation, LeadTemperature } from "@convoform/db/src/schema";
import {
  getVisibleConversationLabels,
  leadTemperatureEnum,
} from "@convoform/db/src/schema/conversations/conversationLabels";
import { z } from "zod/v4";

/** What a link from the analytics page limits the responses table to. */
export type ResponsesFilter = {
  temperature: LeadTemperature;
  /** First day that counts, in the viewer's calendar. Null for all time. */
  since: string | null;
};

const TEMPERATURE_PARAM = "lead";
const SINCE_PARAM = "since";

export function getResponsesTableHref(
  formId: string,
  filter?: ResponsesFilter,
) {
  const path = `/forms/${formId}/conversations/table`;
  if (!filter) return path;

  const params = new URLSearchParams({
    [TEMPERATURE_PARAM]: filter.temperature,
    ...(filter.since ? { [SINCE_PARAM]: filter.since } : {}),
  });
  return `${path}?${params}`;
}

/** Ignores values that a person mistyped in the address. */
export function parseResponsesFilter(
  params: Pick<URLSearchParams, "get">,
): ResponsesFilter | null {
  const temperature = leadTemperatureEnum.safeParse(
    params.get(TEMPERATURE_PARAM),
  );
  if (!temperature.success) return null;
  const since = z.iso.date().safeParse(params.get(SINCE_PARAM));

  return {
    temperature: temperature.data,
    since: since.success ? since.data : null,
  };
}

export function matchesResponsesFilter(
  { createdAt, metaData }: Pick<Conversation, "createdAt" | "metaData">,
  { temperature, since }: ResponsesFilter,
) {
  return (
    getVisibleConversationLabels(metaData).temperature?.value === temperature &&
    (since === null || createdAt >= getStartOfDay(since))
  );
}

export function describeResponsesFilter({
  temperature,
  since,
}: ResponsesFilter) {
  const leads = `${temperature} leads`;
  if (since === null) return leads;
  const date = getStartOfDay(since).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${leads} since ${date}`;
}

/** Midnight where the viewer is. `new Date(day)` would be midnight in UTC. */
function getStartOfDay(day: string) {
  return new Date(`${day}T00:00:00`);
}
