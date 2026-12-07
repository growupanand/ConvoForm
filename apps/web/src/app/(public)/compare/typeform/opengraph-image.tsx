import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt =
  "ConvoForm vs Typeform: an honest comparison of AI follow-ups, templates, integrations and pricing.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    eyebrow: "Compare",
    title: "Typeform vs ConvoForm",
    description:
      "An honest comparison: when Typeform's templates, integrations and enterprise controls win, and when ConvoForm's follow-ups and open-source model fit.",
  });
}
