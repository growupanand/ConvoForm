import { PageShell } from "../../_components/pageShell";
import IntegrationListLoading from "./_components/integrationListLoading";

export default function Loading() {
  return (
    <PageShell title="Integrations">
      <IntegrationListLoading />
    </PageShell>
  );
}
