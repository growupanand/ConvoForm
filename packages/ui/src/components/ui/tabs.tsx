"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as React from "react";

import { cn } from "../../lib/utils";

const Tabs = TabsPrimitive.Root;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

type TabsListProps = React.ComponentPropsWithoutRef<
  typeof TabsPrimitive.List
> & {
  /**
   * Tab index to slide the indicator from on mount. Used when the tab bar is
   * remounted by a route change so the pill still animates between tabs.
   */
  initialIndicatorIndex?: number;
};

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  TabsListProps
>(({ className, children, initialIndicatorIndex, ...props }, ref) => {
  const listRef = React.useRef<HTMLDivElement>(null);
  const pillRef = React.useRef<HTMLSpanElement>(null);
  const [initialIndex] = React.useState(initialIndicatorIndex);

  const setListRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      listRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  const placePill = React.useCallback(
    (pill: HTMLSpanElement, tab: HTMLElement) => {
      pill.style.transform = `translateX(${tab.offsetLeft}px)`;
      pill.style.width = `${tab.offsetWidth}px`;
    },
    [],
  );

  const movePill = React.useCallback(
    (animate: boolean) => {
      const list = listRef.current;
      const pill = pillRef.current;
      if (!list || !pill) return;

      const activeTab = list.querySelector<HTMLElement>(
        '[role="tab"][aria-selected="true"]',
      );
      if (!activeTab) return;

      if (!animate) {
        const previousTransition = pill.style.transition;
        pill.style.transition = "none";
        placePill(pill, activeTab);
        void pill.offsetWidth;
        pill.style.transition = previousTransition;
      } else {
        placePill(pill, activeTab);
      }
    },
    [placePill],
  );

  useIsomorphicLayoutEffect(() => {
    const list = listRef.current;
    const pill = pillRef.current;
    if (!list || !pill) return;

    const tabs = Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]'));
    const activeTab = tabs.find(
      (tab) => tab.getAttribute("aria-selected") === "true",
    );
    const previousTab =
      typeof initialIndex === "number" ? tabs[initialIndex] : undefined;

    let raf = 0;

    if (
      previousTab &&
      activeTab &&
      previousTab !== activeTab &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const targetTab = activeTab;
      const previousTransition = pill.style.transition;
      pill.style.transition = "none";
      placePill(pill, previousTab);
      void pill.offsetWidth;
      pill.style.transition = previousTransition;
      raf = window.requestAnimationFrame(() => {
        placePill(pill, targetTab);
      });
    } else {
      movePill(false);
    }

    const mutationObserver = new MutationObserver(() => movePill(true));
    mutationObserver.observe(list, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-selected", "data-state"],
    });

    let lastWidth = list.clientWidth;
    const resizeObserver = new ResizeObserver(() => {
      if (list.clientWidth === lastWidth) return;
      lastWidth = list.clientWidth;
      window.cancelAnimationFrame(raf);
      movePill(false);
    });
    resizeObserver.observe(list);

    return () => {
      window.cancelAnimationFrame(raf);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
    };
  }, [initialIndex, movePill, placePill]);

  return (
    <TabsPrimitive.List
      ref={setListRef}
      className={cn(
        "t-tabs relative inline-flex items-center justify-center",
        className,
      )}
      {...props}
    >
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {children}
    </TabsPrimitive.List>
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "t-tab ring-offset-background focus-visible:ring-ring inline-flex items-center justify-center whitespace-nowrap text-sm font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "ring-offset-background focus-visible:ring-ring mt-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2",
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
