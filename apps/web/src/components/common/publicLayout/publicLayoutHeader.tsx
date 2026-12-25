import { BrandLogo } from "@/components/common/brandLogo";
import { GithubStars } from "@/components/common/publicLayout/githubStars";
import { HeaderAuth } from "@/components/common/publicLayout/headerAuth";
import {
  openSourcePath,
  pricingPath,
  registerPath,
  repositoryUrl,
  useCasesPath,
} from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";
import { Github } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FeaturesMenu, MobileMenu } from "./headerMenus";

const navLinkClass =
  "inline-flex min-h-10 items-center rounded-full px-3 font-body text-[0.9375rem] font-medium text-marketing-ink transition-colors duration-150 hover:bg-marketing-sky";

export function PublicLayoutHeader({
  className,
  hideSignIn = false,
}: { className?: string; hideSignIn?: boolean }) {
  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b border-marketing-hair-soft bg-marketing-paper",
        className,
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center gap-2 px-5 sm:px-8">
        <BrandLogo variant="lockup" size={24} href="/" className="shrink-0" />

        {!hideSignIn && (
          <nav
            aria-label="Main"
            className="flex flex-1 items-center justify-end gap-1"
          >
            <div className="mr-auto ml-6 hidden items-center gap-0.5 min-[960px]:flex">
              <FeaturesMenu />
              <Link href={useCasesPath} className={navLinkClass}>
                Use cases
              </Link>
              <Link href={pricingPath} className={navLinkClass}>
                Pricing
              </Link>
              <Link href={openSourcePath} className={navLinkClass}>
                Open source
              </Link>
            </div>

            <a
              href={repositoryUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label="ConvoForm on GitHub"
              className={cn(
                navLinkClass,
                "hidden gap-1.5 min-[1100px]:inline-flex",
              )}
            >
              <Github className="size-4" aria-hidden="true" />
              <Suspense fallback={null}>
                <GithubStars />
              </Suspense>
            </a>

            <HeaderAuth />

            <Link
              href={registerPath}
              prefetch={false}
              className="hidden min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-marketing-blue-600 px-5 font-body text-[0.9375rem] font-semibold leading-none text-white transition-colors duration-150 hover:bg-marketing-blue-700 min-[420px]:inline-flex"
            >
              Start free
            </Link>

            <MobileMenu />
          </nav>
        )}
      </div>
    </header>
  );
}
