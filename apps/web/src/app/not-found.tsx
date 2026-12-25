import { PublicLayout } from "@/components/common/publicLayout/publicLayout";
import {
  Bubble,
  ButtonLink,
  Container,
  PageTitle,
} from "@/components/marketing/ui";
import { featuresPath } from "@/lib/marketingPaths";

export default function NotFound() {
  return (
    <PublicLayout>
      <main
        data-tone="dark"
        className="min-w-0 bg-marketing-blue-600 py-16 text-white sm:py-24"
      >
        <Container>
          <Bubble
            voice="form"
            onDark
            className="max-w-[44rem] rounded-[2rem] rounded-bl-lg px-6 py-6 sm:px-10 sm:py-9"
          >
            <PageTitle>This page took a wrong turn</PageTitle>
            <p className="mt-5 max-w-[34rem] font-body text-lg leading-[1.55] text-marketing-muted">
              It was moved, renamed or never existed. Where would you like to go
              instead?
            </p>
          </Bubble>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <ButtonLink href={featuresPath} variant="outlineDark">
              See the features
            </ButtonLink>
            <ButtonLink href="/" variant="answer">
              Back to home
            </ButtonLink>
          </div>
        </Container>
      </main>
    </PublicLayout>
  );
}
