"use client";

import { Tabs, TabsList, TabsTrigger } from "@convoform/ui";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { fontWeights } from "@/lib/font-weight";
import Link from "next/link";

type Props = {
  formId: string;
};

export type NavLink = {
  link: string;
  name: string;
  isActive?: boolean;
  getIsActive?: (link: string) => boolean;
  disabled?: boolean;
  activeClassName?: string;
};

// Keeps the active tab across route-level remounts so the pill can slide
// from the previous tab instead of snapping.
const lastActiveTabByForm = new Map<string, string>();

export default function MainNavTab({ formId }: Readonly<Props>) {
  const pathName = usePathname();
  const currentFormId = formId;
  const isAlreadyOnConversationsPage = pathName.includes("conversations");

  const tabLinks = [
    {
      link: `/forms/${currentFormId}`,
      name: "Editor",
      isActive: pathName === `/forms/${currentFormId}`,
    },
    {
      name: "Responses",
      link: `/forms/${currentFormId}/conversations`,
      isActive: isAlreadyOnConversationsPage,
    },
    {
      name: "Settings",
      link: `/forms/${currentFormId}/settings`,
      isActive:
        pathName.includes("settings") ||
        pathName.includes("integrations") ||
        pathName.includes("channels"),
    },
  ] as NavLink[];

  const activeTab = tabLinks.find((link) => link.isActive);
  const activeTabName = activeTab?.name;
  const activeTabIndex = tabLinks.findIndex((link) => link.isActive);
  const previousTabName = lastActiveTabByForm.get(currentFormId);
  const previousTabIndex = previousTabName
    ? tabLinks.findIndex((link) => link.name === previousTabName)
    : -1;

  const initialIndicatorIndexRef = useRef<number | undefined>(
    previousTabIndex >= 0 && previousTabIndex !== activeTabIndex
      ? previousTabIndex
      : undefined,
  );

  useEffect(() => {
    if (activeTabName) {
      lastActiveTabByForm.set(currentFormId, activeTabName);
    }
  }, [currentFormId, activeTabName]);

  return (
    <Tabs value={activeTab?.name} className="w-full">
      <TabsList
        className="w-full"
        initialIndicatorIndex={initialIndicatorIndexRef.current}
      >
        {tabLinks.map((link) => (
          <TabsTrigger
            value={link.name}
            key={`${link.link}-${link.name}`}
            asChild
            className="flex-1"
            disabled={link.disabled}
          >
            <Link href={link.link}>
              <TabLabel label={link.name} isActive={link.isActive} />
            </Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/**
 * Weight changes on selection without moving neighbours: an invisible
 * semibold copy reserves the width, the visible label animates the variable
 * font's weight + optical size in the same grid cell.
 */
function TabLabel({
  label,
  isActive,
}: Readonly<{ label: string; isActive?: boolean }>) {
  return (
    <span className="inline-grid">
      <span
        className="col-start-1 row-start-1 transition-[font-variation-settings] duration-[80ms] ease-out motion-reduce:transition-none"
        style={{
          fontVariationSettings: isActive
            ? fontWeights.semibold
            : fontWeights.normal,
        }}
      >
        {label}
      </span>
      <span
        aria-hidden="true"
        className="invisible col-start-1 row-start-1"
        style={{ fontVariationSettings: fontWeights.semibold }}
      >
        {label}
      </span>
    </span>
  );
}
