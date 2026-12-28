import {
  PermissionFieldset,
  ReadOnlyNotice,
} from "@/components/common/readOnlyAccess";
import { Zap } from "lucide-react";
import FormIntegrationsSettings from "../../integrations/_components/formIntegrationsSettings";

type Props = {
  params: Promise<{ formId: string }>;
};

export default async function IntegrationsSettingsPage(props: Props) {
  const params = await props.params;
  const { formId } = params;

  return (
    <div>
      <h2 className="mb-5 font-medium capitalize text-2xl ">
        <Zap className="mr-2 inline size-6 text-green-600" />
        <span>Integrations</span>
      </h2>
      <ReadOnlyNotice permissions={{ integration: ["manage"] }} />
      <PermissionFieldset permissions={{ integration: ["manage"] }}>
        <FormIntegrationsSettings formId={formId} />
      </PermissionFieldset>
    </div>
  );
}
