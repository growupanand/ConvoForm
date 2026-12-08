import { formSubmissionSchema } from "@convoform/db/src/schema";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { FormViewer } from "@/components/formViewer";
import { FormContextProvider } from "@/components/formViewer/formContext";
import { getSession } from "@/lib/getOrganizationId";
import { api } from "@/trpc/server";
import { isFormOrganizationMember } from "@convoform/api/src/actions/conversation/isFormOrganizationMember";
import { db } from "@convoform/db";
import { FormDesignLayout } from "./_components/formDesignLayout";
import { FormNotPublishedScreen } from "./_components/formNotPublishedScreen";
import { FormSubmissionPageHeader } from "./_components/header";

interface FormViewerPageProps {
  params: Promise<{ formId: string }>;
}

const getFormStatus = cache((formId: string) =>
  api.form.getPublicStatus({ id: formId }),
);

const getFormById = cache((formId: string) =>
  api.form.getOneWithFields({ id: formId }),
);

export async function generateMetadata(
  props: Readonly<FormViewerPageProps>,
): Promise<Metadata> {
  const { formId } = await props.params;
  const status = await getFormStatus(formId);

  if (!status?.isPublished) {
    return { title: "Submit Form" };
  }

  const formData = await getFormById(formId);

  if (!formData) {
    return { title: "Submit Form" };
  }

  return {
    title: formData.name,
    description: formData.overview,
    openGraph: {
      title: formData.name,
      description: formData.overview,
      type: "website",
      images: ["/api/og"],
    },
    twitter: {
      card: "summary_large_image",
      title: formData.name,
      description: formData.overview,
      images: ["/api/og"],
    },
  };
}

export default async function FormViewPage(
  props: Readonly<FormViewerPageProps>,
) {
  const params = await props.params;
  const { formId } = params;
  const status = await getFormStatus(formId);

  if (!status) {
    notFound();
  }

  if (!status.isPublished) {
    return <FormNotPublishedScreen />;
  }

  const formData = await getFormById(formId);

  const isValidForm = formSubmissionSchema.safeParse(formData).success;

  if (!formData || !isValidForm) {
    notFound();
  }

  const { showOrganizationName, showOrganizationLogo } = formData;
  const showHeader = showOrganizationName || showOrganizationLogo;

  const session = await getSession();
  const isOwnerPreview = await isFormOrganizationMember(
    formData.organizationId,
    session?.user.id,
    { db },
  );

  return (
    <FormContextProvider form={formData} isOwnerPreview={isOwnerPreview}>
      <FormDesignLayout>
        {showHeader && <FormSubmissionPageHeader form={formData} />}
        <div
          className="container max-w-[800px]  absolute inset-0"
          data-marketing-screenshot="public-form"
        >
          <FormViewer />
        </div>
      </FormDesignLayout>
    </FormContextProvider>
  );
}
