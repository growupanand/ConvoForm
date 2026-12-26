import { UseCasePage } from "@/components/marketing/useCasePage";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { jobApplicationUseCasePath } from "@/lib/marketingPaths";
import { jobApplicationContent } from "./content";

export const metadata = createPageMetadata({
  title: "Job Application Forms with AI Follow-ups",
  description:
    "Collect experience, CTC, notice period, location and links in one AI conversation. Unclear answers get a follow-up, so recruiters start the call prepared.",
  path: jobApplicationUseCasePath,
});

export default function Page() {
  return <UseCasePage content={jobApplicationContent} />;
}
