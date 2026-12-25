import type { Metadata } from "next";
import { siteUrl } from "./marketingPaths";

export function createPageMetadata({
  title,
  description,
  path,
}: { title: string; description: string; path: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    twitter: { card: "summary_large_image", title, description },
    openGraph: { title, description, url: `${siteUrl}${path}` },
  };
}
