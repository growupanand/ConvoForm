import { UseCasePage } from "@/components/marketing/useCasePage";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { customerFeedbackUseCasePath } from "@/lib/marketingPaths";
import { customerFeedbackContent } from "./content";

export const metadata = createPageMetadata({
  title: "Customer Feedback Forms That Ask Why",
  description:
    "Go beyond a star rating. ConvoForm follows up on short answers, labels sentiment, and collects feedback in English and Hindi from one link.",
  path: customerFeedbackUseCasePath,
});

export default function Page() {
  return <UseCasePage content={customerFeedbackContent} />;
}
