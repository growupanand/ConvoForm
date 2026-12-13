import { Spinner } from "@/components/common/spinner";
import { PageShell } from "../../_components/pageShell";

export default function Loading() {
  return (
    <PageShell title="Invitations">
      <div className="flex justify-center py-10">
        <Spinner size="lg" />
      </div>
    </PageShell>
  );
}
