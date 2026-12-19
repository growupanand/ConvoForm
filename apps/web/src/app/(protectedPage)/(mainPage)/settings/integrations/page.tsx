import type { Metadata } from "next";
import { PageShell } from "../../_components/pageShell";
import { IntegrationList } from "./_components/integrationList";

export const metadata: Metadata = {
  title: "Integrations",
};

/**
 * Server component for the Integrations page.
 *
 * @example
 * ```tsx
 * <IntegrationsPage />
 * ```
 */
export default function IntegrationsPage() {
  return (
    <PageShell title="Integrations">
      <IntegrationList />
    </PageShell>
  );
}
