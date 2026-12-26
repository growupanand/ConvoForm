import { releaseSchema, releases } from "@convoform/release";

import { PageHero } from "@/components/marketing/pageHero";
import { ButtonLink, Container } from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { changelogPath, repositoryUrl } from "@/lib/marketingPaths";

import {
  ChangelogTimeline,
  OlderReleaseEntry,
} from "./_components/changelogTimeline";
import { OlderReleases } from "./_components/loadOlderReleases";
import { hasReleaseNotes } from "./_components/releaseNotes";
import { summarizeRelease } from "./_components/releaseSummary";

export const metadata = createPageMetadata({
  title: "Changelog",
  description:
    "Product updates and new features in ConvoForm, release by release.",
  path: changelogPath,
});

const LATEST_RELEASE_COUNT = 8;

function getReleases() {
  const parsed = releaseSchema.array().safeParse(releases);
  return parsed.success ? parsed.data : [];
}

export default function ChangelogPage() {
  const parsedReleases = getReleases().filter(
    (release) => release.commits.length > 0 || hasReleaseNotes(release.version),
  );
  const latestReleases = parsedReleases
    .slice(0, LATEST_RELEASE_COUNT)
    .map((release) =>
      summarizeRelease(release, hasReleaseNotes(release.version)),
    );

  const olderReleases = parsedReleases
    .slice(LATEST_RELEASE_COUNT)
    .map((release) =>
      summarizeRelease(release, hasReleaseNotes(release.version)),
    );

  return (
    <main className="min-w-0">
      <PageHero
        tone="mist"
        title="Changelog"
        lead="What changed in ConvoForm, release by release. The newest is at the top."
        actions={
          <ButtonLink
            href={`${repositoryUrl}/issues/new?template=feature_request.yml`}
            variant="primary"
            external
          >
            Suggest a feature
          </ButtonLink>
        }
      />

      <section
        aria-label="Release history"
        className="min-w-0 bg-marketing-paper pb-20 pt-6 sm:pb-28 sm:pt-10"
      >
        <Container>
          <ChangelogTimeline releases={latestReleases} />

          <OlderReleases
            anchors={olderReleases.map((release) => release.anchor)}
            firstVersion={olderReleases[0]?.version}
          >
            {olderReleases.map((release) => (
              <OlderReleaseEntry key={release.version} release={release} />
            ))}
          </OlderReleases>
        </Container>
      </section>
    </main>
  );
}
