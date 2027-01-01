import { FormAnalytics } from "./_components/analytics/formAnalytics";

type Props = {
  params: Promise<{ formId: string }>;
};

export default async function ConversationsStatsPage(props: Readonly<Props>) {
  const { formId } = await props.params;

  return <FormAnalytics formId={formId} />;
}
