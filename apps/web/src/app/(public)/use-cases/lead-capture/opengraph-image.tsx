import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt =
  "ConvoForm for lead capture: clear scope, budget and timing before the first call.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Know the job before you call back",
    description:
      "Scope, budget and timing from an enquiry that started with “need a quote”.",
  });
}
