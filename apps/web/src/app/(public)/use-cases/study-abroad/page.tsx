import { UseCasePage } from "@/components/marketing/useCasePage";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { studyAbroadUseCasePath } from "@/lib/marketingPaths";
import { studyAbroadContent } from "./content";

export const metadata = createPageMetadata({
  title: "Student Intake Forms for Study Abroad Consultants",
  description:
    "Collect destination, course, intake, marks, budget and test details through an AI conversation. Give your study-abroad counsellors context before the first call.",
  path: studyAbroadUseCasePath,
});

export default function Page() {
  return <UseCasePage content={studyAbroadContent} />;
}
