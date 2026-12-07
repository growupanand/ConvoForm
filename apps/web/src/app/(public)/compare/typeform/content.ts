import { PLAN_LIMITS, formatFileSize } from "@convoform/common";
import { BETA_LIMITS } from "@convoform/file-storage/constants";

import {
  articlesPath,
  demoPath,
  jobApplicationArticlePath,
  jobApplicationUseCasePath,
  studyAbroadArticlePath,
  studyAbroadUseCasePath,
  useCasesPath,
} from "@/lib/marketingPaths";

/**
 * Comparison copy and verified claims.
 *
 * Typeform pricing and feature claims were checked against the public
 * typeform.com pricing page on 2026-11-08 and re-checked on 2026-12-08.
 * ConvoForm limits come from the same constants the product uses, so the page
 * cannot drift from the plan it describes.
 */
export const VERIFIED_ON = "2026-12-08";
export const VERIFIED_ON_LABEL = "8 Dec 2026";
export const FIRST_VERIFIED_ON_LABEL = "8 Nov 2026";

export const typeformSources = {
  pricing: {
    label: "Typeform pricing",
    url: "https://www.typeform.com/pricing/",
  },
  freePlan: {
    label: "Typeform Free plan",
    url: "https://help.typeform.com/hc/en-us/articles/360032972852-Free-plan",
  },
  clarify: {
    label: "Typeform Clarify with AI",
    url: "https://help.typeform.com/hc/en-us/articles/31042031941780-Clarify-with-AI",
  },
  faqWithAi: {
    label: "Typeform FAQ with AI",
    url: "https://help.typeform.com/hc/en-us/articles/35164536449940-FAQ-with-AI",
  },
  platformOverview: {
    label: "Typeform platform overview",
    url: "https://www.typeform.com/platform-overview",
  },
  templates: {
    label: "Typeform templates",
    url: "https://www.typeform.com/surveys",
  },
  exportResponses: {
    label: "Typeform response exports",
    url: "https://help.typeform.com/hc/en-us/articles/360029253572-Export-your-responses",
  },
  hiddenFields: {
    label: "Typeform hidden fields",
    url: "https://help.typeform.com/hc/en-us/articles/360052676612-Using-URL-parameters-formerly-Hidden-Fields",
  },
  googleSheets: {
    label: "Typeform Google Sheets integration",
    url: "https://help.typeform.com/hc/en-us/articles/360029256192-How-to-set-up-the-Typeform-Google-Sheets-integration",
  },
  fileUpload: {
    label: "Typeform file upload",
    url: "https://help.typeform.com/hc/en-us/articles/360051567012-File-Upload-question",
  },
  payments: {
    label: "Typeform payment question",
    url: "https://help.typeform.com/hc/en-us/articles/360052321991-Payment-question-Stripe-integration",
  },
  customDomains: {
    label: "Typeform custom domains",
    url: "https://help.typeform.com/hc/en-us/articles/4404606584852-Custom-domains-for-Enterprise-plus-and-Growth-Custom-accounts",
  },
  multiLanguage: {
    label: "Typeform multi-language forms",
    url: "https://help.typeform.com/hc/en-us/articles/23541138531732-Create-multi-language-forms",
  },
  businessPro: {
    label: "Typeform Business Pro plan",
    url: "https://help.typeform.com/hc/en-us/articles/55691716892948-Business-Pro-plan",
  },
} as const;

export type TypeformSourceId = keyof typeof typeformSources;

export const convoformSources = {
  license: {
    label: "Apache 2.0 license",
    url: "https://github.com/growupanand/ConvoForm/blob/main/LICENSE",
  },
  pricing: {
    label: "Free beta limits",
    url: "https://github.com/growupanand/ConvoForm/blob/main/packages/common/src/config/bmp/pricing.ts",
  },
  fileLimits: {
    label: "File-storage limits",
    url: "https://github.com/growupanand/ConvoForm/blob/main/packages/file-storage/src/constants.ts",
  },
  selfHosting: {
    label: "Self-hosting guide",
    url: "https://docs.convoform.com/getting-started/self-hosting",
  },
  changelog: {
    label: "Changelog",
    url: "https://www.convoform.com/changelog",
  },
} as const;

export const convoformSourceList = Object.values(convoformSources);

export const typeformSourceGroups: ReadonlyArray<{
  title: string;
  ids: ReadonlyArray<TypeformSourceId>;
}> = [
  {
    title: "Plans and prices",
    ids: ["pricing", "freePlan", "businessPro"],
  },
  {
    title: "AI question types",
    ids: ["clarify", "faqWithAi"],
  },
  {
    title: "Features and limits",
    ids: [
      "platformOverview",
      "templates",
      "exportResponses",
      "hiddenFields",
      "googleSheets",
      "fileUpload",
      "payments",
      "customDomains",
      "multiLanguage",
    ],
  },
];

export const hero = {
  titleLead: "Typeform vs ConvoForm,",
  titleAccent: "honestly",
  intro:
    "Typeform has AI follow-ups, 3,000+ templates and 300+ integrations. It is the category default for a reason. This page is about when that reason applies to you, and when ConvoForm is the better fit.",
  disclosure:
    "We sell ConvoForm. That is exactly why every Typeform price and feature claim below is dated and linked to its source. If we got something wrong, tell us.",
} as const;

export const shortAnswer = {
  typeform: {
    title: "Choose Typeform if",
    items: [
      "You need a template today",
      "You depend on 300+ integrations",
      "You need payments or multi-language",
      "You need SSO, HIPAA or enterprise controls",
    ],
  },
  convoform: {
    title: "Choose ConvoForm if",
    items: [
      "You need follow-ups driven by every field",
      "You want open source or self-hosting",
      "You collect intake, not a survey",
      "You want a free beta with no paid tier",
    ],
  },
} as const;

export const mechanismIntro = {
  eyebrow: "The real difference",
  titleLead: "Branching picks a path.",
  titleAccent: "A\u00A0follow-up writes the question.",
  body: "Typeform does have AI clarification. The difference is not existence. It is where the follow-up lives and who has to set it up.",
} as const;

export const mechanismRows: ReadonlyArray<{
  label: string;
  typeform: string;
  convoform: string;
  source?: TypeformSourceId;
}> = [
  {
    label: "What starts the follow-up?",
    typeform:
      "You add a Clarify with AI question type to an open-ended question.",
    convoform:
      "The field's description. When an answer does not meet it, the follow-up is generated.",
    source: "clarify",
  },
  {
    label: "Where is it available?",
    typeform:
      "Not on Free, Basic, Plus or Business. Typeform's help centre lists it on higher-tier plans.",
    convoform: "Every field, free while ConvoForm is in beta.",
    source: "clarify",
  },
  {
    label: "How many follow-ups?",
    typeform:
      "Up to 2 personalised clarification questions per open-ended question.",
    convoform:
      "A follow-up for each answer that needs one, across the whole form.",
    source: "clarify",
  },
  {
    label: "How is it positioned?",
    typeform:
      "An add-on AI question type, alongside FAQ with AI and the rest of the builder.",
    convoform: "How the form is answered by default.",
    source: "faqWithAi",
  },
] as const;

export const mechanismExample = {
  title: "What that looks like in practice",
  caption:
    "Illustrative example from a study-abroad intake. The field asks for a budget with a currency and a scope, so the follow-up asks for both.",
  messages: [
    { from: "ai", text: "What budget do you have in mind for your studies?" },
    { from: "user", text: "20" },
    {
      from: "follow-up",
      text: "Thanks! Is that in INR, and does 20 cover tuition only or living costs too?",
    },
    { from: "user", text: "20 lakh INR a year, including living" },
  ],
  saved: "Budget: ₹20 lakh / year, tuition + living",
} as const;

export const mechanismLinks = [
  {
    label: "Read Typeform's Clarify with AI source",
    href: typeformSources.clarify.url,
    external: true,
  },
  {
    label: "Read Typeform's FAQ with AI source",
    href: typeformSources.faqWithAi.url,
    external: true,
  },
  {
    label: "Why a follow-up is not a conditional branch",
    href: studyAbroadArticlePath,
    external: false,
  },
  {
    label: "What a follow-up asks that a branch cannot",
    href: jobApplicationArticlePath,
    external: false,
  },
] as const;

export type CompareStatus = "yes" | "no" | "partial" | "text";

export type CompareCell = {
  status: CompareStatus;
  label: string;
};

export type FeatureRow = {
  feature: string;
  convoform: CompareCell;
  typeform: CompareCell;
  source?: TypeformSourceId;
};

export const featureGroups: ReadonlyArray<{
  title: string;
  rows: ReadonlyArray<FeatureRow>;
}> = [
  {
    title: "Conversation",
    rows: [
      {
        feature: "Follow-up when an answer is vague",
        convoform: { status: "yes", label: "Every field" },
        typeform: {
          status: "partial",
          label: "Higher tiers; Talent $119/mo yearly",
        },
        source: "clarify",
      },
      {
        feature: "Follow-up driven by the field description",
        convoform: { status: "yes", label: "Yes" },
        typeform: { status: "no", label: "Add-on question type" },
        source: "clarify",
      },
      {
        feature: "Conditional branching",
        convoform: { status: "no", label: "Follow-ups instead" },
        typeform: { status: "yes", label: "Logic jumps" },
        source: "freePlan",
      },
      {
        feature: "Conversational Q&A for respondents",
        convoform: { status: "no", label: "No dedicated mode" },
        typeform: { status: "yes", label: "FAQ with AI" },
        source: "faqWithAi",
      },
      {
        feature: "AI form generation from a description",
        convoform: {
          status: "yes",
          label: `${PLAN_LIMITS.FREE_AI_GENERATIONS_PER_MONTH}/month free`,
        },
        typeform: { status: "yes", label: "Included on Free" },
        source: "freePlan",
      },
    ],
  },
  {
    title: "Builder and brand",
    rows: [
      {
        feature: "Template gallery",
        convoform: { status: "no", label: "No gallery" },
        typeform: { status: "yes", label: "3,000+ templates" },
        source: "templates",
      },
      {
        feature: "Payment questions",
        convoform: { status: "no", label: "Not included" },
        typeform: { status: "yes", label: "Paid plans, from $28/mo yearly" },
        source: "payments",
      },
      {
        feature: "Multi-language forms",
        convoform: { status: "no", label: "Not included" },
        typeform: {
          status: "yes",
          label: "Growth Flow, $266/mo yearly",
        },
        source: "multiLanguage",
      },
      {
        feature: "Custom domain / subdomain",
        convoform: { status: "no", label: "Not included" },
        typeform: {
          status: "yes",
          label: "Plus subdomain; Enterprise domain",
        },
        source: "customDomains",
      },
      {
        feature: "File upload",
        convoform: {
          status: "yes",
          label: `JPG/PDF, ${formatFileSize(BETA_LIMITS.MAX_FILE_SIZE)}`,
        },
        typeform: { status: "yes", label: "Paid plans, from $28/mo yearly" },
        source: "fileUpload",
      },
    ],
  },
  {
    title: "Data and integrations",
    rows: [
      {
        feature: "CSV or XLSX export",
        convoform: { status: "yes", label: "CSV" },
        typeform: { status: "yes", label: "CSV / XLSX" },
        source: "exportResponses",
      },
      {
        feature: "Google Sheets",
        convoform: { status: "yes", label: "Two-way sync" },
        typeform: { status: "yes", label: "Native integration" },
        source: "googleSheets",
      },
      {
        feature: "Hidden fields / URL parameters",
        convoform: { status: "yes", label: "Yes" },
        typeform: { status: "yes", label: "Yes" },
        source: "hiddenFields",
      },
      {
        feature: "Drop-off analytics",
        convoform: { status: "no", label: "Not included" },
        typeform: { status: "yes", label: "Business, $91/mo yearly" },
        source: "pricing",
      },
      {
        feature: "Integrations and imports",
        convoform: {
          status: "partial",
          label: "Sheets, CSV, Forms import",
        },
        typeform: { status: "yes", label: "300+" },
        source: "platformOverview",
      },
    ],
  },
  {
    title: "Trust, deployment and scale",
    rows: [
      {
        feature: "Open source",
        convoform: { status: "yes", label: "Apache 2.0" },
        typeform: { status: "no", label: "Closed source" },
      },
      {
        feature: "Self-hosting",
        convoform: { status: "yes", label: "Docker + your Postgres" },
        typeform: { status: "no", label: "SaaS only" },
      },
      {
        feature: "SSO, HIPAA, compliance",
        convoform: { status: "no", label: "Not offered" },
        typeform: { status: "yes", label: "Enterprise (custom)" },
        source: "pricing",
      },
      {
        feature: "Data residency",
        convoform: {
          status: "partial",
          label: "Singapore cloud; self-host anywhere",
        },
        typeform: { status: "yes", label: "US / EU (Enterprise)" },
        source: "pricing",
      },
      {
        feature: "Paid tiers",
        convoform: { status: "no", label: "None yet" },
        typeform: {
          status: "yes",
          label: "Basic to Enterprise, from $28/mo yearly",
        },
        source: "pricing",
      },
    ],
  },
] as const;

export const typeformFreePlan = {
  name: "Free",
  monthly: "$0",
  yearly: "$0",
  responses: "10 responses a month",
  notes:
    "Unlimited forms; branching; templates; response exports; Typeform AI for building forms.",
  source: "freePlan" as TypeformSourceId,
} as const;

export const typeformPaidPlans: ReadonlyArray<{
  name: string;
  monthly: string;
  yearly: string;
  responses: string;
  notes: string;
  source: TypeformSourceId;
}> = [
  {
    name: "Basic",
    monthly: "$39",
    yearly: "$28",
    responses: "100 / month",
    notes: "1 user; AI form creation; logic; integrations.",
    source: "pricing",
  },
  {
    name: "Plus",
    monthly: "$79",
    yearly: "$56",
    responses: "1,000 / month",
    notes: "3 users; remove Typeform branding; custom subdomain.",
    source: "pricing",
  },
  {
    name: "Business",
    monthly: "$129",
    yearly: "$91",
    responses: "10,000 / month",
    notes: "5 users; drop-off rates; conversion tracking; priority support.",
    source: "pricing",
  },
  {
    name: "Talent",
    monthly: "$169",
    yearly: "$119",
    responses: "3,000 / month",
    notes: "3 users; HR-focused; includes Clarify with AI.",
    source: "pricing",
  },
  {
    name: "Growth Flow",
    monthly: "$379",
    yearly: "$266",
    responses: "10,000 / month",
    notes:
      "5 users; Salesforce; multi-language; email and SMS follow-ups; 1,500 enrichments.",
    source: "pricing",
  },
  {
    name: "Enterprise",
    monthly: "Custom",
    yearly: "Custom",
    responses: "Custom",
    notes: "SSO; HIPAA; GDPR; US/EU data centers; white-label; custom domains.",
    source: "pricing",
  },
] as const;

export const convoformPlan = {
  name: "ConvoForm (beta)",
  price: "$0",
  responses: `${PLAN_LIMITS.FREE_RESPONSES} responses total`,
  forms: `${PLAN_LIMITS.FREE_FORMS} forms`,
  storage: formatFileSize(PLAN_LIMITS.FREE_STORAGE_BYTES),
  ai: `${PLAN_LIMITS.FREE_AI_GENERATIONS_PER_MONTH} AI form generations/month, ${PLAN_LIMITS.FREE_AI_FIELDS_PER_GENERATION} fields each`,
  files: `Files up to ${formatFileSize(BETA_LIMITS.MAX_FILE_SIZE)}, kept ${BETA_LIMITS.RETENTION_DAYS} days`,
  note: "No paid tiers yet. Beta limits may change when the beta ends.",
} as const;

export const businessProNote =
  "Typeform's help centre describes a Business Pro plan, but no public price was listed on the pricing page on 8 December 2026. This page does not quote a Business Pro price. See the Business Pro source in the verification section.";

export const pickTypeform = [
  {
    title: "You need 3,000+ templates",
    body: "Typeform's template gallery is a real head start. ConvoForm has no template gallery; you describe the form and let AI draft it, or build the fields yourself.",
  },
  {
    title: "You depend on 300+ integrations",
    body: "Typeform advertises 300+ integrations. ConvoForm connects Google Sheets and handles CSV export, Google Forms import and file upload. If your stack needs native connectors, Typeform wins.",
  },
  {
    title: "You need enterprise controls",
    body: "SSO, HIPAA, GDPR, US/EU data centers and white-label are part of Typeform Enterprise. ConvoForm has no SSO, HIPAA or compliance certifications today.",
  },
  {
    title: "You need payments or multi-language",
    body: "Typeform supports payment questions and multi-language forms on paid plans. ConvoForm has neither today.",
  },
  {
    title: "You need drop-off analytics",
    body: "Typeform Business adds drop-off rates and conversion tracking. ConvoForm shows responses and transcripts, not funnel analytics.",
  },
] as const;

export const pickConvoform = [
  {
    title: "The answer quality is the point",
    body: "Every field can describe what a complete answer looks like. When a reply is vague, ConvoForm can ask before saving it. Typeform's Clarify with AI is a higher-tier add-on, capped at two questions per question.",
  },
  {
    title: "You want open source or self-hosting",
    body: "ConvoForm is Apache 2.0. Run it with Docker Compose, your own PostgreSQL and your own model key. Built-in auth means no external auth account. Typeform is closed-source SaaS.",
  },
  {
    title: "You collect intake, not a survey",
    body: 'Study-abroad profiles, job applications and similar forms where "20" needs a currency and a scope. ConvoForm is built for that conversation.',
  },
  {
    title: "You want a free beta",
    body: `ConvoForm gives you ${PLAN_LIMITS.FREE_RESPONSES} responses in total, ${PLAN_LIMITS.FREE_FORMS} forms, ${formatFileSize(PLAN_LIMITS.FREE_STORAGE_BYTES)} of storage and ${PLAN_LIMITS.FREE_AI_GENERATIONS_PER_MONTH} AI generations a month. No credit card. Typeform Free gives 10 responses a month.`,
  },
  {
    title: "You need Sheets, CSV or Google Forms",
    body: "ConvoForm has two-way Google Sheets sync, create-a-form-from-a-spreadsheet, CSV export and Google Forms import. It is enough for a small team; it is not a 300-integration platform.",
  },
] as const;

export const faqs = [
  {
    question: "Does Typeform have AI follow-ups?",
    answer:
      "Yes. Typeform has Clarify with AI, a manually added question type that generates up to two personalised clarification questions on an open-ended answer. It is not available on Free, Basic, Plus or Business; Typeform's help centre lists it on higher-tier plans. Typeform also has FAQ with AI, a conversational question type that answers respondent questions. ConvoForm's difference is that every field's description can drive a follow-up across the form, and it is free while in beta.",
  },
  {
    question: "Is ConvoForm really free?",
    answer:
      "Yes, while ConvoForm is in beta. The free plan includes 500 responses in total per organization, 10 forms, 100 MB of file storage and 5 AI form generations per month with up to 8 fields each. There are no paid tiers yet. Beta limits may change when the beta ends.",
  },
  {
    question: "Can I self-host ConvoForm?",
    answer:
      "Yes. ConvoForm is open source under Apache 2.0. The self-hosting guide covers Docker Compose, your own PostgreSQL database and your own AI provider key. Auth is built in, so you do not need an external auth account. Resend is needed in production only for sign-in email.",
  },
  {
    question: "Does ConvoForm have templates, payments or 300+ integrations?",
    answer:
      "No. ConvoForm has no template gallery, no payment field, no multi-language forms, no custom domains and a small integration set: Google Sheets, CSV, Google Forms import and file upload. If you need those features today, Typeform is the better choice.",
  },
] as const;

export const closing = {
  titleLead: "Try the difference",
  titleAccent: "on a real form.",
  body: "Open the demo, answer a few questions, and see what gets saved. Then decide whether the conversation is worth it for your intake.",
  links: {
    demo: demoPath,
    register: "/auth/register",
    useCases: useCasesPath,
    studyAbroad: studyAbroadUseCasePath,
    jobApplication: jobApplicationUseCasePath,
    articles: articlesPath,
  },
} as const;
