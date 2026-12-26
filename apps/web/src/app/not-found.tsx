import { PublicLayout } from "@/components/common/publicLayout/publicLayout";
import { PipNote } from "@/components/marketing/pip";
import {
  ButtonLink,
  Lead,
  PageTitle,
  Section,
} from "@/components/marketing/ui";
import { featuresPath } from "@/lib/marketingPaths";

export default function NotFound() {
  return (
    <PublicLayout>
      <main className="min-w-0">
        <Section className="border-t-0" containerClassName="lg:py-32">
          <PageTitle className="max-w-[14ch]">
            This page took a wrong turn
          </PageTitle>
          <Lead className="mt-5">It was moved, renamed or never existed.</Lead>
          <PipNote mood="thinking" className="mt-8">
            Where would you like to go instead?
          </PipNote>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/">Back to home</ButtonLink>
            <ButtonLink href={featuresPath} variant="outline">
              See the features
            </ButtonLink>
          </div>
        </Section>
      </main>
    </PublicLayout>
  );
}
