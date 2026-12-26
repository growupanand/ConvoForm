import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt =
  "ConvoForm sharing: personal links, hidden fields, bulk links and Telegram.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Who are you sending it to?",
    description:
      "One form, a personal link for everyone. On the web or in Telegram.",
  });
}
