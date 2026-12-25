import {
  ArticlePage,
  createArticleMetadata,
} from "@/components/marketing/articlePage";
import { studyAbroadArticlePath } from "@/lib/marketingPaths";
import * as content from "./content";

export const metadata = createArticleMetadata(content.article);

export default function Page() {
  return (
    <ArticlePage
      content={content}
      breadcrumb="Job applications"
      closing="Got a question candidates answer badly?"
      related={{
        heading: "The same idea, applied to a student budget",
        body: "A student types “20” for budget, and the follow-up asks for the currency and what the amount covers. Start there if you want the mechanism without the hiring context.",
        label: "Read the study-abroad article",
        href: studyAbroadArticlePath,
      }}
    />
  );
}
