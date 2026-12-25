import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt = "ConvoForm pricing: free while in beta.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "What does it cost?",
    description:
      "Nothing while we're in beta. Every feature is included, with no credit card.",
  });
}
