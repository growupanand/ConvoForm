import type { Metadata } from "next";

import { PageShell } from "../_components/pageShell";
import { DashboardContent } from "./_components/dashboardContent";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <PageShell title="Dashboard">
      <DashboardContent />
    </PageShell>
  );
}
