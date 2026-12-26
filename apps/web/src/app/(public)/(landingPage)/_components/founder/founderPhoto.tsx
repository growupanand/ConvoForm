import Image from "next/image";

import { FOUNDER_NAME, FOUNDER_PHOTO_URL } from "./content";

export function FounderPhoto() {
  return (
    <Image
      src={FOUNDER_PHOTO_URL}
      alt={FOUNDER_NAME}
      width={72}
      height={72}
      sizes="72px"
      loading="lazy"
      unoptimized
      className="size-[72px] shrink-0 rounded-full bg-marketing-mist object-cover"
    />
  );
}
