import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
  renderOgImage,
} from "@/components/marketing/ogImage";

export const alt =
  "ConvoForm integrations: Google Sheets, Excel, webhooks, CSV and email.";
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Where should the answers go?",
    description:
      "Google Sheets, your Excel file, signed webhooks, CSV or email.",
  });
}
