import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt =
  "ConvoForm AI conversations: follow-ups on unclear answers in English and Hindi.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "It asks. It listens. It asks again.",
    description:
      "Unclear answers get a follow-up, in English or Hindi, in a tone that suits you.",
  });
}
