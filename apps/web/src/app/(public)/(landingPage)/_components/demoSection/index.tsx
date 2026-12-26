"use client";

import { ButtonLink } from "@/components/marketing/ui";
import { demoPath } from "@/lib/marketingPaths";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { DemoSectionSkeleton } from "./demoSectionSkeleton";

// The demo brings the form viewer, tRPC and validation code with it. Phones get
// a link instead, so they never download any of it.
const DemoSectionDesktop = dynamic(
  () => import("./demoSectionDesktop").then((mod) => mod.DemoSectionDesktop),
  { ssr: false, loading: () => <DemoSectionSkeleton /> },
);

function useDesktopViewport() {
  // Start from the desktop layout, but render nothing until matchMedia has run
  // so phones never mount the demo or open a websocket.
  const [isDesktop, setIsDesktop] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");

    const sync = () => {
      setIsDesktop(mediaQuery.matches);
    };

    sync();
    setMounted(true);
    mediaQuery.addEventListener("change", sync);

    return () => mediaQuery.removeEventListener("change", sync);
  }, []);

  return { isDesktop, mounted };
}

function MobileDemoCta() {
  return (
    <ButtonLink href={demoPath} className="w-full sm:w-auto">
      Try a live form
    </ButtonLink>
  );
}

export function DemoSection() {
  const { isDesktop, mounted } = useDesktopViewport();

  if (!mounted) {
    return null;
  }

  if (!isDesktop) {
    return <MobileDemoCta />;
  }

  return <DemoSectionDesktop />;
}
