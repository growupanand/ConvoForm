/** Public marketing routes shared by the header, footer, sitemap and pages. */

export const siteUrl = "https://www.convoform.com";

export const featuresPath = "/features";
export const conversationsFeaturePath = "/features/ai-conversations";
export const formBuilderFeaturePath = "/features/form-builder";
export const responsesFeaturePath = "/features/responses";
export const integrationsFeaturePath = "/features/integrations";
export const sharingFeaturePath = "/features/sharing";

export const pricingPath = "/pricing";
export const openSourcePath = "/open-source";

export const useCasesPath = "/use-cases";
export const studyAbroadUseCasePath = "/use-cases/study-abroad";
export const jobApplicationUseCasePath = "/use-cases/job-application";
export const leadCaptureUseCasePath = "/use-cases/lead-capture";
export const customerFeedbackUseCasePath = "/use-cases/customer-feedback";

export const articlesPath = "/articles";

/** Honest Typeform comparison page. */
export const typeformComparePath = "/compare/typeform";

/** Study-abroad article linked from the use-case page and sitemap. */
export const studyAbroadArticlePath =
  "/articles/study-abroad-conversational-intake";

/** Job-application article linked from the use-case page and article index. */
export const jobApplicationArticlePath =
  "/articles/job-application-conversational-screening";

export const changelogPath = "/changelog";

/** Public demo form linked from marketing CTAs. */
export const demoPath = "/view/demo";

export const registerPath = "/auth/register";

export const docsUrl = "https://docs.convoform.com";
export const selfHostingDocsUrl =
  "https://docs.convoform.com/getting-started/self-hosting";
export const repositoryUrl = "https://github.com/growupanand/ConvoForm";

/** The feature pages, in the order the header and footer list them. */
export const featurePages = [
  {
    label: "AI conversations",
    href: conversationsFeaturePath,
    description: "Questions, follow-ups, languages and tone",
  },
  {
    label: "Form builder",
    href: formBuilderFeaturePath,
    description: "Draft with AI, import, design, publish",
  },
  {
    label: "Responses",
    href: responsesFeaturePath,
    description: "Summaries, labels, analytics, export",
  },
  {
    label: "Integrations",
    href: integrationsFeaturePath,
    description: "Google Sheets, Excel and webhooks",
  },
  {
    label: "Sharing",
    href: sharingFeaturePath,
    description: "Links, hidden fields and Telegram",
  },
] as const;
