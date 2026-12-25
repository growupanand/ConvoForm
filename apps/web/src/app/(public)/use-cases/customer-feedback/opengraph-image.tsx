import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt =
  "ConvoForm for customer feedback: follow-ups that find the reason behind a rating.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "How was your visit?",
    description:
      "“It was ok” becomes “waited 25 minutes for food”, after one follow-up.",
  });
}
