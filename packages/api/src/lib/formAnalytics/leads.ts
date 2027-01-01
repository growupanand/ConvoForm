import { leadTemperatureEnum } from "@convoform/db/src/schema";
import { getVisibleConversationLabels } from "@convoform/db/src/schema/conversations/conversationLabels";
import type { AnalyticsConversation, LeadCount } from "./types";

/** The temperature that the response itself shows, if it shows one. */
function getLeadTemperature({ leadTemperature }: AnalyticsConversation) {
  return leadTemperature
    ? getVisibleConversationLabels({ labels: { temperature: leadTemperature } })
        .temperature?.value
    : undefined;
}

export function hasLeadTemperature(conversation: AnalyticsConversation) {
  return getLeadTemperature(conversation) !== undefined;
}

export function countLeads(
  conversations: AnalyticsConversation[],
): LeadCount[] {
  const temperatures = conversations.map(getLeadTemperature);

  return leadTemperatureEnum.options.map((temperature) => ({
    temperature,
    count: temperatures.filter((value) => value === temperature).length,
  }));
}
