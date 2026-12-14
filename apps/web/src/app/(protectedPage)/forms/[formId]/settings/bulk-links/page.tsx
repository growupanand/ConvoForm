import { Share2 } from "lucide-react";
import type { Metadata } from "next";

import { BulkShareLinksPage } from "../_components/bulkShareLinksPage";

export const metadata: Metadata = {
  title: "Bulk share links",
};

type Props = {
  params: Promise<{ formId: string }>;
};

export default async function BulkLinksSettingsPage(props: Props) {
  const { formId } = await props.params;

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-medium text-2xl">
          <Share2 className="mr-2 inline size-6 text-slate-600" />
          <span>Bulk share links</span>
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Generate one link per row from a spreadsheet, with hidden field values
          already filled in.
        </p>
      </div>
      <BulkShareLinksPage formId={formId} />
    </div>
  );
}
