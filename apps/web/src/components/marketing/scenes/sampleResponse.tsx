"use client";

import ConversationDetail from "@/app/(protectedPage)/forms/[formId]/conversations/_components/conversationDetail";
import type { Conversation, Transcript } from "@convoform/db/src/schema";
import { useEffect, useMemo, useRef } from "react";

const fields: ReadonlyArray<[name: string, value: string]> = [
  ["Full name", "Priya Nair"],
  ["Work email", "priya@example.com"],
  ["Company", "Lakeview Clinics"],
  ["Team size", "120"],
  ["Current tool", "Paper, Google Forms"],
  ["Project details", "Intake at six clinics"],
  ["Yearly budget", "₹20 lakh"],
  ["Go live", "1 March 2027"],
  ["Decision maker", "Dr Anil Rao, operations"],
];

const chat: ReadonlyArray<[ask: string, answer: string]> = [
  ["Hi! Who am I speaking with?", "Priya Nair"],
  [
    "Nice to meet you, Priya. What email should we reply to?",
    "priya@example.com",
  ],
  ["Which company is this for?", "Lakeview Clinics"],
  [
    "What would you like to use the forms for?",
    "patient intake. we have six clinics and half the patients prefer Hindi",
  ],
  ["How are you collecting this today?", "paper mostly"],
  [
    "Is it paper at all six clinics, or something else at a few?",
    "two of them use google forms",
  ],
  ["How many people will use it?", "about 120 staff"],
  ["Do you have a budget in mind?", "around 20. do you sign a data agreement?"],
  [
    "I'll pass that question on. Is it ₹20 lakh a year, or for the whole project?",
    "a year",
  ],
  ["When would you like to go live?", "march"],
  ["Would the first week of March work?", "yes, the 1st"],
  [
    "Last one. Who makes the final decision?",
    "Dr Anil Rao, he heads operations",
  ],
];

const transcript: Transcript[] = [
  ...chat.flatMap(([ask, answer]): Transcript[] => [
    { role: "assistant", content: ask },
    { role: "user", content: answer },
  ]),
  { role: "assistant", content: "Form completed successfully!" },
];

function buildSample(): Conversation {
  // Built from local parts, so every visitor reads the same clock time.
  const createdAt = new Date(2026, 11, 26, 10, 2, 41);
  const finishedAt = new Date(2026, 11, 26, 10, 6, 29);
  const label = (value: string) => ({
    value,
    score: 0.94,
    provider: "sample",
    timestamp: finishedAt,
  });

  return {
    id: "sample",
    name: "Priya Nair",
    createdAt,
    updatedAt: finishedAt,
    finishedAt,
    isInProgress: false,
    formId: "sample",
    formVersionId: null,
    organizationId: "sample",
    formOverview: "Demo request",
    currentFieldId: null,
    channelType: "web",
    channelSenderId: null,
    transcript,
    formFieldResponses: fields.map(([fieldName, fieldValue]) => ({
      id: fieldName,
      fieldName,
      fieldDescription: fieldName,
      fieldValue,
      fieldConfiguration: { inputType: "text", inputConfiguration: {} },
    })),
    metaData: {
      userAgent: {
        os: { name: "iOS" },
        browser: { name: "Safari" },
        device: { vendor: "Apple" },
      },
      geoDetails: { country: "IN", flag: "🇮🇳", city: "Bengaluru" },
      language: "en",
      insights: {
        tldr: "Priya wants to replace paper intake at six clinics with forms in Hindi and English, for 120 staff. The budget is ₹20 lakh a year and they want to go live on 1 March.",
        externalQueries: ["Do you sign a data agreement?"],
        generatedAt: finishedAt,
      },
      labels: {
        tone: label("enthusiastic"),
        sentiment: label("positive"),
        temperature: label("Hot"),
      },
      trackingParams: {
        utm_source: "linkedin",
        utm_medium: "paid",
        utm_campaign: "clinic-intake",
        account_owner: "meera",
      },
    },
  };
}

/** The app's own response page, filled with a sample conversation. */
export function SampleResponse() {
  const conversation = useMemo(buildSample, []);
  const page = useRef<HTMLDivElement>(null);

  // On a phone the details in the bar scroll sideways. Keys must reach them.
  useEffect(() => {
    const details = page.current?.querySelector<HTMLElement>(
      ".sticky .overflow-x-auto",
    );
    if (details && details.scrollWidth > details.clientWidth)
      details.tabIndex = 0;
  }, []);

  return (
    <div ref={page} className="mk-app-page">
      <ConversationDetail conversation={conversation} />
    </div>
  );
}
