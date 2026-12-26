import { ChartColumnIncreasing } from "lucide-react";
import { FormAnalytics } from "./_components/analytics/formAnalytics";

type Props = {
  params: Promise<{ formId: string }>;
};

export default async function ConversationsStatsPage(props: Readonly<Props>) {
  const params = await props.params;

  const { formId } = params;

  return (
    <div>
      <h2 className="mb-5 font-medium capitalize text-2xl ">
        <ChartColumnIncreasing className="mr-2 size-6 inline" />
        <span className="transition-all-conversation-heading">Responses</span>{" "}
        <span>Analytics</span>
      </h2>
      <FormAnalytics formId={formId} />
    </div>
  );
}
