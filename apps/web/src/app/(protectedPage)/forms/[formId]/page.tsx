"use client";
import { Suspense, use, useState } from "react";

import { Card, Skeleton } from "@convoform/ui";

import {
  FormEditorCard,
  FormEditorFormSkeleton,
} from "@/app/(protectedPage)/forms/[formId]/_components/formEditor/formEditorCard";
import FormPreviewBrowser from "@/app/(protectedPage)/forms/[formId]/_components/formEditor/formPreviewBrowser";
import MainNavTab from "@/app/(protectedPage)/forms/[formId]/_components/mainNavTab";
import { FormEditPageLayout } from "@/components/formEditPageLayout";
import {
  FormContextProvider,
  type PreviewMode,
} from "@/components/formViewer/formContext";
import { usePermission } from "@/contexts/OrganizationRoleContext";
import { authClient } from "@/lib/auth-client";
import { api } from "@/trpc/react";
import { FormDesignEditor } from "./_components/formDesignEditor";
import { FormFieldsReadOnly } from "./_components/formFieldsReadOnly";
import NotFound from "./not-found";

type Props = {
  params: Promise<{ formId: string }>;
};

export default function FormPage(props: Props) {
  const params = use(props.params);
  const { formId } = params;

  return (
    <Suspense fallback={<FormPageLoading formId={formId} />}>
      <FormPageContent formId={formId} />
    </Suspense>
  );
}

function FormPageContent({ formId }: { formId: string }) {
  const [previewMode, setPreviewMode] = useState<PreviewMode>("design");
  const canEdit = usePermission({ form: ["update"] });
  const { data: organization, isPending: isOrganizationPending } =
    authClient.useActiveOrganization();
  const [data] = api.form.getDraftWithFields.useSuspenseQuery(
    {
      id: formId,
    },
    {
      // throwOnError: false,
    },
  );

  if (isOrganizationPending) {
    return <FormPageLoading formId={formId} />;
  }

  if (!data || !organization) {
    return <NotFound />;
  }

  return (
    <FormContextProvider form={data} isDraftPreview previewMode={previewMode}>
      <FormEditPageLayout
        leftSidebar={
          <div className="h-full w-full flex flex-col space-y-4">
            <MainNavTab formId={formId} />
            <div className="relative min-h-0 grow overflow-auto">
              <Card className="  border-0 bg-transparent shadow-none">
                {canEdit ? (
                  <FormEditorCard form={data} />
                ) : (
                  <FormFieldsReadOnly form={data} />
                )}
              </Card>
            </div>
          </div>
        }
        rightSidebar={
          canEdit ? (
            <FormDesignEditor
              organizationId={organization.id}
              formId={formId}
            />
          ) : undefined
        }
      >
        <FormPreviewBrowser
          formId={formId}
          previewMode={previewMode}
          onPreviewModeChange={canEdit ? setPreviewMode : undefined}
        />
      </FormEditPageLayout>
    </FormContextProvider>
  );
}

function FormPageLoading({ formId }: { formId: string }) {
  return (
    <FormEditPageLayout
      leftSidebar={
        <div className="flex h-full w-full flex-col space-y-4">
          <MainNavTab formId={formId} />
          <div className="relative min-h-0 grow overflow-auto">
            <Card className="border-0 bg-transparent shadow-none">
              <FormEditorFormSkeleton />
            </Card>
          </div>
        </div>
      }
      rightSidebar={<FormDesignEditor.Skeleton />}
    >
      <Skeleton className="h-full w-full " />
    </FormEditPageLayout>
  );
}
