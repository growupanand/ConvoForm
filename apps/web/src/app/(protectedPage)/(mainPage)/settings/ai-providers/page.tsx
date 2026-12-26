import { Badge } from "@convoform/ui";
import type { Metadata } from "next";

import { PageShell } from "../../_components/pageShell";
import { AiProvidersManager } from "./_components/aiProvidersManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI providers",
};

export default function AiProvidersPage() {
  return (
    <PageShell
      title={
        <div className="flex flex-wrap items-center gap-x-2">
          <h1 className="py-2 text-xl font-semibold">AI providers</h1>
          <Badge variant="secondary">Experimental</Badge>
        </div>
      }
    >
      <AiProvidersManager />
    </PageShell>
  );
}
