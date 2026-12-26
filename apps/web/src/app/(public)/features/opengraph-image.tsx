import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt =
  "ConvoForm features: what the conversational form builder does today.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "What can ConvoForm do?",
    description:
      "AI follow-ups, nine answer types, Google Sheets, webhooks, summaries and more. All live today.",
  });
}
