import {
  PermissionFieldset,
  ReadOnlyNotice,
} from "@/components/common/readOnlyAccess";
import { api } from "@/trpc/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@convoform/ui";
import { SlidersHorizontal } from "lucide-react";
import { FormPublishToggle } from "../_components/formPublishToggle";
import { DefaultScreenSettings } from "./_components/defaultScreenSettings";
import { HiddenFieldsSettings } from "./_components/hiddenFieldsSettings";
import { ResponseLabelsSettings } from "./_components/responseLabelsSettings";
import { SmartFollowUpsSettings } from "./_components/smartFollowUpsSettings";

type Props = {
  params: Promise<{ formId: string }>;
};

export default async function GeneralSettingsPage(props: Props) {
  const params = await props.params;
  const { formId } = params;
  const form = await api.form.getOne({ id: formId });

  return (
    <div>
      <h2 className="mb-5 font-medium capitalize text-2xl">
        <SlidersHorizontal className="mr-2 inline size-6 text-slate-600" />
        <span>General</span>
      </h2>
      <ReadOnlyNotice permissions={{ form: ["update"] }} />
      <PermissionFieldset
        permissions={{ form: ["update"] }}
        className="space-y-4"
      >
        {form && (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Form visibility
                </CardTitle>
                <CardDescription>
                  Published forms are open for responses. Unpublished forms are
                  hidden from respondents.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FormPublishToggle form={form} />
              </CardContent>
            </Card>
            <DefaultScreenSettings form={form} />
          </>
        )}
        <div id="hidden-fields">
          <HiddenFieldsSettings formId={formId} />
        </div>
        <SmartFollowUpsSettings formId={formId} />
        <ResponseLabelsSettings formId={formId} />
      </PermissionFieldset>
    </div>
  );
}
