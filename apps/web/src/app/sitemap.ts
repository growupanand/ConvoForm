import {
  articlesPath,
  changelogPath,
  customerFeedbackUseCasePath,
  demoPath,
  featurePages,
  featuresPath,
  jobApplicationArticlePath,
  jobApplicationUseCasePath,
  leadCaptureUseCasePath,
  openSourcePath,
  pricingPath,
  siteUrl,
  studyAbroadArticlePath,
  studyAbroadUseCasePath,
  typeformComparePath,
  useCasesPath,
} from "@/lib/marketingPaths";
import type { MetadataRoute } from "next";

type Entry = [
  path: string,
  priority: number,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
];

const entries: Entry[] = [
  ["/", 1, "daily"],
  [featuresPath, 0.9, "monthly"],
  ...featurePages.map(({ href }): Entry => [href, 0.8, "monthly"]),
  [pricingPath, 0.9, "monthly"],
  [openSourcePath, 0.8, "monthly"],
  [useCasesPath, 0.8, "monthly"],
  [leadCaptureUseCasePath, 0.7, "monthly"],
  [customerFeedbackUseCasePath, 0.7, "monthly"],
  [jobApplicationUseCasePath, 0.7, "monthly"],
  [studyAbroadUseCasePath, 0.7, "monthly"],
  [typeformComparePath, 0.8, "monthly"],
  [articlesPath, 0.7, "monthly"],
  [studyAbroadArticlePath, 0.7, "monthly"],
  [jobApplicationArticlePath, 0.7, "monthly"],
  [changelogPath, 0.8, "weekly"],
  ["/privacy", 0.3, "yearly"],
  ["/terms", 0.3, "yearly"],
  [demoPath, 0.6, "monthly"],
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return entries.map(([path, priority, changeFrequency]) => ({
    url: `${siteUrl}${path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}
