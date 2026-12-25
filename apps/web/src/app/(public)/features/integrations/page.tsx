import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import { DestinationsScene } from "@/components/marketing/scenes/destinationsScene";
import {
  ButtonLink,
  CheckList,
  Lead,
  ProductShot,
  RegisterButton,
  Section,
  SectionTitle,
  SpecList,
  Split,
} from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  docsUrl,
  featuresPath,
  integrationsFeaturePath,
} from "@/lib/marketingPaths";
import { NextFeature } from "../_components/nextFeature";

export const metadata = createPageMetadata({
  title: "Google Sheets, Excel and webhook integrations",
  description:
    "Send finished form responses to Google Sheets, fill your own Excel file, or post signed webhooks to your server, Zapier, Make or n8n. CSV export and email alerts included.",
  path: integrationsFeaturePath,
});

const payload = `{
  "type": "response.completed",
  "version": "1",
  "timestamp": "2026-12-14T10:42:07.120Z",
  "data": {
    "responseId": "resp_example",
    "formId": "form_example",
    "formName": "Project inquiry",
    "submittedAt": "2026-12-14T10:42:05.884Z",
    "fields": [
      {
        "fieldName": "Budget range",
        "fieldValue": "₹10–12 lakh",
        "inputType": "text"
      }
    ],
    "metadata": {
      "source": "web",
      "language": "en",
      "trackingParams": { "utm_source": "newsletter" }
    },
    "labels": {
      "sentiment": "positive",
      "leadTemperature": "Hot"
    }
  }
}`;

const sheetRows = [
  ["Arjun Menon", "Café or shop", "₹18–20 lakh", "Meera"],
  ["Sneha Iyer", "Home", "₹3–4 lakh", "Meera"],
  ["Priya Nair", "Home", "₹10–12 lakh", ""],
] as const;

function SheetVisual() {
  return (
    <figure>
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable table needs keyboard access
        tabIndex={0}
        className="overflow-x-auto rounded-2xl border border-marketing-hair bg-marketing-paper"
      >
        <table className="w-full min-w-[32rem] border-collapse text-left font-body text-[0.9375rem]">
          <caption className="sr-only">
            Example spreadsheet with a new row added by ConvoForm
          </caption>
          <thead>
            <tr className="bg-[#e7f4ec]">
              {["Client", "Space", "Budget", "Assigned to"].map((column) => (
                <th
                  key={column}
                  scope="col"
                  className="border-r border-marketing-hair px-4 py-3 font-semibold last:border-r-0"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheetRows.map((row, rowIndex) => (
              <tr
                key={row[0]}
                className={
                  rowIndex === sheetRows.length - 1
                    ? "bg-marketing-answer-soft font-semibold"
                    : "text-marketing-muted"
                }
              >
                {row.map((cell, index) => (
                  <td
                    key={`${row[0]}-${index}`}
                    className="border-r border-t border-marketing-hair px-4 py-3 last:border-r-0"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="mt-3 font-body text-sm text-marketing-text">
        Illustrative data. The new row is marked, and your own “Assigned to”
        column is left alone.
      </figcaption>
    </figure>
  );
}

export default function IntegrationsPage() {
  return (
    <main className="min-w-0">
      <PageHero
        breadcrumb={[
          { label: "Features", href: featuresPath },
          { label: "Integrations" },
        ]}
        title="Answers go where the work is"
        lead="Send every finished conversation to a spreadsheet, your own server or an automation tool. Set it up once for each form."
        actions={
          <>
            <RegisterButton variant="answer" />
            <ButtonLink
              href={`${docsUrl}/concepts/integrations`}
              variant="outlineDark"
              external
            >
              Read the docs
            </ButtonLink>
          </>
        }
      />

      <Section labelledBy="overview-heading">
        <Split
          id="overview-heading"
          title="Five places one answer can land"
          visual={<DestinationsScene />}
        >
          <Lead>
            Only finished conversations are sent. Your own test runs and
            half-finished ones stay out of your sheet.
          </Lead>
          <Lead>
            Need another app? Point a webhook at a catch hook in Zapier, Make or
            n8n and pass the answers along from there.
          </Lead>
        </Split>
      </Section>

      <Section tone="sky" labelledBy="sheets-heading">
        <Split
          id="sheets-heading"
          title="Your spreadsheet, one row richer"
          flip
          visual={<SheetVisual />}
        >
          <Lead>
            Connect Google Sheets and ConvoForm adds a row for each finished
            response. It never overwrites a row that&apos;s already there.
          </Lead>
          <CheckList
            className="text-marketing-muted"
            items={[
              "Build a new form from the columns you already have",
              "Choose which columns to ask about; the rest stay empty",
              "Stops and tells you if someone renames a column",
              "Using Excel? Download a copy of your workbook with the answers filled in",
            ]}
          />
        </Split>
      </Section>

      <Section tone="night" labelledBy="webhooks-heading">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionTitle id="webhooks-heading">
              Webhooks that keep trying
            </SectionTitle>
            <Lead className="mt-5 text-white/85">
              Every request is signed, so your server can check that it came
              from ConvoForm. If your endpoint is down, delivery is tried up to
              8 times.
            </Lead>
            <CheckList
              onDark
              className="mt-7 text-white/85"
              items={[
                "HMAC-SHA256 signature with standard webhook headers",
                "A log with status, response time and number of attempts",
                "Up to 10 endpoints for each form",
                "An endpoint that keeps failing is switched off",
              ]}
            />
            <ButtonLink
              href={`${docsUrl}/concepts/integrations/webhooks`}
              variant="outlineDark"
              external
              className="mt-8"
            >
              Webhook docs
            </ButtonLink>
          </div>
          <figure className="min-w-0">
            <pre
              // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable code needs keyboard access
              tabIndex={0}
              className="overflow-x-auto rounded-2xl border border-white/15 bg-[#060d22] p-5 font-mono text-[0.8125rem] leading-[1.65] text-[#d7e3ff] sm:p-6"
            >
              <code>{payload}</code>
            </pre>
            <figcaption className="mt-3 font-body text-sm text-white/75">
              A response.completed event with sample values
            </figcaption>
          </figure>
        </div>
        <ProductShot
          name="webhook-log"
          onDark
          className="mx-auto mt-14 max-w-[56rem]"
          sizes="(min-width: 960px) 896px, (min-width: 640px) 100vw, 150vw"
          alt="Delivery log for a webhook endpoint, listing status, HTTP code, latency, attempts and time"
        />
      </Section>

      <Section labelledBy="more-heading">
        <SectionTitle id="more-heading">Also built in</SectionTitle>
        <div className="mt-10">
          <SpecList
            items={[
              {
                term: "CSV export",
                detail:
                  "Download every response with its answers, status and labels.",
              },
              {
                term: "Email alerts",
                detail: "An email to you for each completed response.",
              },
              {
                term: "Google Forms import",
                detail:
                  "Bring questions in from a form you already have in Drive.",
              },
              {
                term: "Telegram",
                detail:
                  "Connect your own bot and people can answer the form in a Telegram chat.",
              },
            ]}
          />
          <p className="mt-6 max-w-[65ch] font-body text-marketing-muted">
            There&apos;s no direct CRM or applicant-tracking connection today. A
            webhook is the way to reach those.
          </p>
        </div>
      </Section>

      <NextFeature current={integrationsFeaturePath} />
      <ClosingCta question="Where should the answers go?" />
    </main>
  );
}
