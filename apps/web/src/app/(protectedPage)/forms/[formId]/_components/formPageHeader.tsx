"use client";

import { authClient } from "@/lib/auth-client";
import { Button, Skeleton } from "@convoform/ui";
import { ArrowLeft } from "lucide-react";
import { usePathname } from "next/navigation";

import { LinkN } from "@/components/common/linkN";
import { UserMenu } from "@/components/userMenu";
import { usePermission } from "@/contexts/OrganizationRoleContext";
import { api } from "@/trpc/react";
import ChangeNameInput from "./changeNameInput";
import { FormAutosaveStatusIndicator } from "./formEditor/quietAutosave";
import { FormPublishControls } from "./formPublishControls";
import { ShareFormPopover } from "./shareFormPopover";

type Props = {
  formId: string;
};

function FormPageHeader({ formId }: Readonly<Props>) {
  const pathname = usePathname();
  const isEditorPage = pathname === `/forms/${formId}`;
  const { data: organization, isPending: isOrganizationPending } =
    authClient.useActiveOrganization();
  const canEdit = usePermission({ form: ["update"] });
  const { data, isLoading } = api.form.getOne.useQuery({
    id: formId,
  });

  const canAccessForm =
    organization && data && data.organizationId === organization.id;

  if (isLoading || isOrganizationPending || !canAccessForm) {
    return <FormEditorPageHeaderSkeleton />;
  }

  return (
    <div className="form-editor-topbar flex w-full items-center justify-between gap-4 border-b border-border/60 py-1">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          asChild
          className="h-8 gap-1 px-2 text-muted-foreground hover:text-foreground"
        >
          <LinkN href="/forms">
            <ArrowLeft size={15} className="me-1.5" />
            <span>Forms</span>
          </LinkN>
        </Button>
        {!canEdit ? (
          <h1 className="min-w-0 flex-1 truncate px-1.5 text-base font-medium">
            {data.name}
          </h1>
        ) : data ? (
          <div className="min-w-0 flex-1">
            <ChangeNameInput
              form={data}
              className="h-8 w-full rounded-md border-transparent bg-transparent px-1.5 text-base font-medium hover:border-transparent hover:ps-1.5 focus-visible:border-transparent focus-visible:ps-1.5 focus-visible:bg-accent/60 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </div>
        ) : (
          <span>Form not found</span>
        )}
        {isEditorPage && canEdit ? <FormAutosaveStatusIndicator /> : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <ShareFormPopover
          form={data}
          triggerVariant="ghost"
          triggerClassName="h-8 px-2 text-muted-foreground hover:text-foreground"
        />
        <FormPublishControls formId={formId} appearance="quiet" />
        <UserMenu />
      </div>
    </div>
  );
}

const FormEditorPageHeaderSkeleton = () => {
  return (
    <div className="flex items-center justify-between gap-x-4">
      <div className="inline-flex grow items-center">
        <Skeleton className="size-5" />
        <Skeleton className="mx-2 size-5" />
        <Skeleton className="h-5 w-24" />
        <Skeleton className="mx-2 size-5" />
        <Skeleton className="h-5 w-32" />
      </div>
      <div className="flex items-center justify-end gap-x-4 pe-6">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="size-8 rounded-full" />
      </div>
    </div>
  );
};

FormPageHeader.Skeleton = FormEditorPageHeaderSkeleton;

export { FormPageHeader as FormEditorPageHeader };
