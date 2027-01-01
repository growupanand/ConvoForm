import type { FormAnalytics } from "@convoform/api";
import { Card } from "@convoform/ui";

import { getResponsesTableHref } from "../responsesFilter";
import { pluralize } from "./analytics.utils";
import { AnalyticsSection } from "./analyticsSection";
import { BarList } from "./chartParts";

type Props = {
  formId: string;
  leads: NonNullable<FormAnalytics["leads"]>;
  since: string | null;
};

/** Hot, warm and cold leads. Each opens the responses it counts. */
export function LeadsSection({ formId, leads, since }: Props) {
  const total = leads.reduce((sum, { count }) => sum + count, 0);

  return (
    <AnalyticsSection
      title="Lead temperature"
      description={
        total > 0
          ? `How ready people are, from ${pluralize(total, "response")} with a clear answer. Click one to see who they are.`
          : "No response in this period has a lead temperature."
      }
    >
      <Card noShadow className="p-4 sm:px-5">
        <BarList
          color="lead"
          rows={leads.map(({ temperature, count }) => ({
            label: temperature,
            count,
            href:
              count > 0
                ? getResponsesTableHref(formId, { temperature, since })
                : undefined,
          }))}
        />
      </Card>
    </AnalyticsSection>
  );
}
