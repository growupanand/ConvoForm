"use client";

import {
  articlesPath,
  changelogPath,
  docsUrl,
  featurePages,
  featuresPath,
  openSourcePath,
  pricingPath,
  registerPath,
  typeformComparePath,
  useCasesPath,
} from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";
import { ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type RefObject, useEffect, useId, useRef, useState } from "react";

/** Close on route change, Escape and a press outside the menu. */
function useDisclosure(rootRef: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      rootRef.current?.querySelector("button")?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, rootRef]);

  return { open, setOpen };
}

export function FeaturesMenu() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { open, setOpen } = useDisclosure(rootRef);
  const panelId = useId();

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 font-body text-[0.9375rem] font-medium text-marketing-ink transition-colors duration-150 hover:bg-marketing-sky aria-expanded:bg-marketing-sky"
      >
        Features
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="absolute left-0 top-[calc(100%+0.75rem)] w-[23rem] rounded-2xl bg-marketing-paper p-2 shadow-[0_18px_50px_-12px_rgba(11,21,51,0.35)]"
      >
        <ul>
          {featurePages.map((page) => (
            <li key={page.href}>
              <Link
                href={page.href}
                className="block rounded-xl px-4 py-3 transition-colors duration-150 hover:bg-marketing-sky"
              >
                <span className="block font-body font-semibold leading-tight text-marketing-ink">
                  {page.label}
                </span>
                <span className="mt-1 block font-body text-sm text-marketing-muted">
                  {page.description}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href={featuresPath}
          className="mt-1 block rounded-xl bg-marketing-sky px-4 py-3 font-body text-sm font-semibold text-marketing-blue-700 hover:bg-marketing-blue-100"
        >
          See every feature
        </Link>
      </div>
    </div>
  );
}

const mobileLinks = [
  { label: "All features", href: featuresPath },
  { label: "Use cases", href: useCasesPath },
  { label: "Pricing", href: pricingPath },
  { label: "Open source", href: openSourcePath },
  { label: "Compare with Typeform", href: typeformComparePath },
  { label: "Articles", href: articlesPath },
  { label: "Changelog", href: changelogPath },
  { label: "Documentation", href: docsUrl },
] as const;

export function MobileMenu() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { open, setOpen } = useDisclosure(rootRef);
  const panelId = useId();

  return (
    <div ref={rootRef} className="min-[960px]:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex size-11 items-center justify-center rounded-full text-marketing-ink transition-colors duration-150 hover:bg-marketing-sky"
      >
        {open ? (
          <X className="size-5" aria-hidden="true" />
        ) : (
          <Menu className="size-5" aria-hidden="true" />
        )}
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-marketing-hair bg-marketing-paper px-5 pb-8 pt-4 shadow-[0_24px_40px_-20px_rgba(11,21,51,0.35)] sm:px-8"
      >
        <ul className="grid">
          {mobileLinks.map((link) => (
            <li key={link.href} className="border-b border-marketing-hair-soft">
              <Link
                href={link.href}
                className="flex min-h-12 items-center rounded-sm font-display text-xl font-semibold text-marketing-ink"
              >
                {link.label}
              </Link>
              {link.href === featuresPath ? (
                <ul className="grid grid-cols-2 gap-x-4 pb-3">
                  {featurePages.map((page) => (
                    <li key={page.href}>
                      <Link
                        href={page.href}
                        className="flex min-h-10 items-center rounded-sm font-body text-[0.9375rem] text-marketing-muted"
                      >
                        {page.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
        <Link
          href={registerPath}
          prefetch={false}
          className="mt-6 flex min-h-12 items-center justify-center rounded-full bg-marketing-blue-600 font-body font-semibold text-white"
        >
          Start free
        </Link>
      </div>
    </div>
  );
}
