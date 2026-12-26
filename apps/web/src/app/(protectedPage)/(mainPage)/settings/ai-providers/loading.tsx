import { PageShell } from "../../_components/pageShell";
import { AiProvidersSkeleton } from "./_components/aiProvidersManager";

export default function Loading() {
  return (
    <PageShell title="AI providers">
      <AiProvidersSkeleton />
    </PageShell>
  );
}
