import { BrandLogo } from "@/components/brandLogo";
import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { appUrl, githubUrl } from "./shared";

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          <BrandLogo />
          <span className="text-fd-muted-foreground text-sm font-normal">
            Docs
          </span>
        </>
      ),
    },
    links: [{ text: "Go to ConvoForm", url: appUrl, external: true }],
    githubUrl,
  };
}
