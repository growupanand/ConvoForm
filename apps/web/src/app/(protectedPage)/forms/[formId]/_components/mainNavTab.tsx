"use client";

import { Tabs, TabsList, TabsTrigger } from "@convoform/ui";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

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
            <Link href={link.link}>{link.name}</Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
