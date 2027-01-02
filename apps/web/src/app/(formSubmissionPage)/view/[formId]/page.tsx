import { DEMO_FORM_ID } from "@convoform/common";
import { formSubmissionSchema } from "@convoform/db/src/schema";
import {
  DEFAULT_LANGUAGE,
  type LanguageCode,
  SUPPORTED_LANGUAGES,
  getFormLanguages,
  matchAcceptLanguage,
  normalizeLanguageCode,
} from "@convoform/db/src/schema";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";

import { FormViewer } from "@/components/formViewer";
import { FormContextProvider } from "@/components/formViewer/formContext";
import { readTrackingParamsFromSearchParams } from "@/lib/trackingParams";
import { api } from "@/trpc/server";
import { FormDesignLayout } from "./_components/formDesignLayout";
import { FormNotPublishedScreen } from "./_components/formNotPublishedScreen";
import { FormSubmissionPageHeader } from "./_components/header";
import { PublicDemoNotice } from "./_components/publicDemoNotice";

interface FormViewerPageProps {
  params: Promise<{ formId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function resolveRequestedLanguage(
  requested: string | string[] | undefined,
): string | null {
  const value = Array.isArray(requested) ? requested[0] : requested;
  return value ?? null;
}

function resolveInitialLanguage(
  form: { defaultLanguage?: string | null; enabledLanguages?: string[] | null },
  searchParams: Record<string, string | string[] | undefined>,
  acceptLanguage: string | null,
): LanguageCode {
  const languages = getFormLanguages(form);
  const queryLanguage = normalizeLanguageCode(
    resolveRequestedLanguage(searchParams.lang),
  );

  if (queryLanguage && languages.includes(queryLanguage)) {
    return queryLanguage;
  }

  return (
    matchAcceptLanguage(acceptLanguage, languages) ??
    languages[0] ??
    DEFAULT_LANGUAGE
  );
}

function resolveNotPublishedLanguage(
  searchParams: Record<string, string | string[] | undefined>,
  acceptLanguage: string | null,
): LanguageCode {
  const queryLanguage = normalizeLanguageCode(
    resolveRequestedLanguage(searchParams.lang),
  );
  if (queryLanguage) return queryLanguage;

  const allLanguages = SUPPORTED_LANGUAGES.map(
    (language) => language.code,
  ) as LanguageCode[];
  return matchAcceptLanguage(acceptLanguage, allLanguages) ?? DEFAULT_LANGUAGE;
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
  const searchParams = await props.searchParams;
  const requestHeaders = await headers();
  const acceptLanguage = requestHeaders.get("accept-language");
  const { formId } = params;
  const status = await getFormStatus(formId);

  if (!status) {
    notFound();
  }

  if (!status.isPublished) {
    return (
      <FormNotPublishedScreen
        language={resolveNotPublishedLanguage(searchParams, acceptLanguage)}
      />
    );
  }

  const formData = await getFormById(formId);

  const isValidForm = formSubmissionSchema.safeParse(formData).success;

  if (!formData || !isValidForm) {
    notFound();
  }

  const { showOrganizationName, showOrganizationLogo } = formData;
  const showHeader = showOrganizationName || showOrganizationLogo;

  const initialLanguage = resolveInitialLanguage(
    formData,
    searchParams,
    acceptLanguage,
  );

  return (
    <FormContextProvider
      form={formData}
      initialFormDesigns={formData.formDesigns}
      initialLanguage={initialLanguage}
      viewerAnalytics={{ formVersionId: formData.formVersionId }}
      initialTrackingParams={readTrackingParamsFromSearchParams(
        formData.hiddenFields,
        searchParams,
      )}
    >
      <FormDesignLayout>
        {showHeader && <FormSubmissionPageHeader form={formData} />}
        <div
          className="container max-w-[800px]  absolute inset-0"
          data-marketing-screenshot="public-form"
        >
          <FormViewer />
        </div>
        {formId === DEMO_FORM_ID && <PublicDemoNotice />}
      </FormDesignLayout>
    </FormContextProvider>
  );
}
