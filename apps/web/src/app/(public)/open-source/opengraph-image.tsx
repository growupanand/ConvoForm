import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt = "ConvoForm is open source and can be self-hosted.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Can I run it myself?",
    description:
      "Yes. Apache 2.0, Docker Compose, your own PostgreSQL and your own AI key.",
  });
}
