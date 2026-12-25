import {
  ArticlePage,
  createArticleMetadata,
} from "@/components/marketing/articlePage";
import { jobApplicationArticlePath } from "@/lib/marketingPaths";
import * as content from "./content";

export const metadata = createArticleMetadata(content.article);

export default function Page() {
  return (
    <ArticlePage
      content={content}
      breadcrumb="Study abroad"
      closing="Got a question people answer badly?"
      related={{
        heading: "The same idea, applied to pay",
        body: "In a job application, “6” under CTC could be current or expected pay. The screening article follows that answer through a branch and through a follow-up.",
        label: "Read the job-application article",
        href: jobApplicationArticlePath,
      }}
    />
  );
}
