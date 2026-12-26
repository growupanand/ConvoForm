import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import { Phone } from "@/components/marketing/phone";
import { PersonalLink } from "@/components/marketing/scenes/personalLink";
import {
  Bubble,
  CheckList,
  Lead,
  ProductShot,
  RegisterButton,
  Section,
  SectionTitle,
  Split,
} from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { featuresPath, sharingFeaturePath } from "@/lib/marketingPaths";
import { NextFeature } from "../_components/nextFeature";

export const metadata = createPageMetadata({
  title: "Share forms with links, hidden fields and Telegram",
  description:
    "Share one link anywhere, personalise it with hidden fields, make up to 5,000 tracked links from a spreadsheet, open the form in Hindi, or let people answer in Telegram.",
  path: sharingFeaturePath,
});

const links = [
  { label: "For everyone", url: "convoform.com/view/studio", extra: "" },
  {
    label: "For your newsletter",
    url: "convoform.com/view/studio",
    extra: "?utm_source=newsletter",
  },
  {
    label: "For clients in Kochi",
    url: "convoform.com/view/studio",
    extra: "?city=Kochi",
  },
  {
    label: "For Hindi speakers",
    url: "convoform.com/view/studio",
    extra: "?lang=hi",
  },
] as const;

export default function SharingPage() {
  return (
    <main className="min-w-0">
      <PageHero
        breadcrumb={[
          { label: "Features", href: featuresPath },
          { label: "Sharing" },
        ]}
        title="One form, a link for everyone"
        lead="Paste it in a WhatsApp group, an Instagram bio or an email. People tap, answer in their browser and never make an account."
        actions={<RegisterButton variant="primary" />}
        visual={
          <ul className="grid gap-2.5">
            {links.map((link) => (
              <li
                key={link.label}
                className="rounded-2xl bg-marketing-paper px-5 py-4"
              >
                <span className="block font-body text-sm text-marketing-text">
                  {link.label}
                </span>
                <span className="mt-1 block font-body [overflow-wrap:anywhere] text-[1.0625rem] font-medium leading-snug">
                  {link.url}
                  <wbr />
                  {link.extra ? (
                    <span className="inline-block font-semibold text-marketing-blue-700">
                      {link.extra}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        }
      />

      <Section defer labelledBy="hidden-heading" tone="mist">
        <Split
          id="hidden-heading"
          title="Ask less by knowing more"
          visual={<PersonalLink />}
        >
          <Lead>
            Put what you already know in the link. Hidden fields save it with
            the response, so you never have to ask which campaign or branch
            somebody came from.
          </Lead>
          <Lead>
            The same values can appear on your welcome and end screens. Change
            the city here and see.
          </Lead>
          <CheckList
            className="text-marketing-muted"
            items={[
              "Up to 20 hidden fields on each form",
              "A fallback word when the value is missing",
              "Values reach your table, your CSV and your webhooks",
            ]}
          />
        </Split>
      </Section>

      <Section defer labelledBy="bulk-heading">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16">
          <SectionTitle id="bulk-heading">
            5,000 personal links from one spreadsheet
          </SectionTitle>
          <Lead>
            Upload a CSV, TSV or Excel file with one row for each person. You
            get the same file back with a link in every row, ready for your mail
            tool.
          </Lead>
        </div>
        <ProductShot
          name="bulk-links"
          className="mt-12"
          alt="Bulk links: a spreadsheet on the left becomes a list of personal form links on the right"
        />
        <Lead className="mt-6">
          Your file is read inside your browser. It isn&apos;t uploaded to us.
        </Lead>
      </Section>

      <Section defer tone="night" labelledBy="telegram-heading">
        <Split
          id="telegram-heading"
          title="Or skip the browser and use Telegram"
          flip
          visual={
            <figure className="rounded-xl bg-white/10 p-5 sm:p-8">
              <div className="grid gap-2.5">
                <Bubble voice="form" onDark>
                  Hi! What kind of space are we designing?
                </Bubble>
                <Bubble voice="person">my shop</Bubble>
                <Bubble voice="form" onDark>
                  Nice. What do you sell, and how big is the shop?
                </Bubble>
                <Bubble voice="person">sarees, 400 sq ft</Bubble>
              </div>
              <figcaption className="mt-5 font-body text-sm text-white/75">
                Illustrative conversation
              </figcaption>
            </figure>
          }
        >
          <Lead className="text-white/85">
            Create a bot with Telegram&apos;s BotFather, paste its token into
            ConvoForm, and your form answers messages there. Responses land in
            the same table.
          </Lead>
          <Lead className="text-white/85">
            Photo and video questions need the web version. WhatsApp works for
            sharing the link; ConvoForm doesn&apos;t run inside it.
          </Lead>
        </Split>
      </Section>

      <Section defer tone="mist" labelledBy="language-heading">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <SectionTitle id="language-heading">
              Send the link in their language
            </SectionTitle>
            <Lead className="mt-5">
              Add <strong className="font-semibold">?lang=hi</strong> and the
              form opens in Hindi. Without it, ConvoForm follows the
              browser&apos;s language, and people can switch on the welcome
              screen.
            </Lead>
          </div>
          <div className="mx-auto grid w-full max-w-[30rem] grid-cols-2 gap-5">
            <Phone screen="hi" alt="The form's welcome screen in Hindi" />
            <Phone screen="hiq" alt="A question in Hindi" className="mt-8" />
          </div>
        </div>
      </Section>

      <NextFeature current={sharingFeaturePath} />
      <ClosingCta question="Who are you sending it to?" />
    </main>
  );
}
