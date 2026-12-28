import type { Metadata } from "next";

import { PageShell } from "../_components/pageShell";
import { CreateFormActions } from "./_components/createFormActions";
import { FormList } from "./_components/formList";

export const metadata: Metadata = {
  title: "Forms",
};

export default function FormsPage() {
  return (
    <PageShell title="Forms" actionButtonBottom={<CreateFormActions />}>
      <FormList />
    </PageShell>
  );
}
