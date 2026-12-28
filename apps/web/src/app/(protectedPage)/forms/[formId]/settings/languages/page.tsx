import { ReadOnlyNotice } from "@/components/common/readOnlyAccess";
import { Languages } from "lucide-react";
import { LanguageSettings } from "../_components/languageSettings";

type Props = {
  params: Promise<{ formId: string }>;
};

export default async function LanguagesSettingsPage(props: Props) {
  const params = await props.params;

  return (
    <div>
      <div className="mb-6">
        <h2 className="font-medium capitalize text-2xl">
          <Languages className="mr-2 inline size-6 text-slate-600" />
          <span>Languages</span>
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Translate your form once, review it, then publish.
        </p>
      </div>
      <ReadOnlyNotice permissions={{ form: ["update"] }} />
      <LanguageSettings formId={params.formId} />
    </div>
  );
}
