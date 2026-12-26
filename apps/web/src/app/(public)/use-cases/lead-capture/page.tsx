import { UseCasePage } from "@/components/marketing/useCasePage";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { leadCaptureUseCasePath } from "@/lib/marketingPaths";
import { leadCaptureContent } from "./content";

export const metadata = createPageMetadata({
  title: "Lead Capture Forms That Ask Follow-up Questions",
  description:
    "Turn a vague enquiry into scope, budget and timing before you call back. ConvoForm follows up on unclear answers and sends each lead to your sheet or webhook.",
  path: leadCaptureUseCasePath,
});

export default function Page() {
  return <UseCasePage content={leadCaptureContent} />;
}
