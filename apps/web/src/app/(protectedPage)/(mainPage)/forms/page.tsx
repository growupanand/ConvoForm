import type { Metadata } from "next";

import { PageShell } from "../_components/pageShell";
import CreateFormButton from "./_components/createFormButton";
import CreateFromSpreadsheetButton from "./_components/createFromSpreadsheetButton";
import { FormList } from "./_components/formList";
import ImportGoogleFormButton from "./_components/importGoogleFormButton";

export const metadata: Metadata = {
  title: "Forms",
};

export default function FormsPage() {
  return (
    <PageShell
      title="Forms"
      actionButtonBottom={
        <div className="flex flex-wrap items-center gap-2">
          <CreateFormButton />
          <ImportGoogleFormButton />
          <CreateFromSpreadsheetButton />
        </div>
      }
    >
      <FormList />
    </PageShell>
  );
}
