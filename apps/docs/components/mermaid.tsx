"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/** Draws a Mermaid chart in the browser and redraws it when the theme changes. */
export function Mermaid({ chart }: Readonly<{ chart: string }>) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const isDark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );

  useEffect(() => {
    let isCurrent = true;

    async function draw() {
      try {
        const { default: mermaid } = await import("mermaid");
        mermaid.initialize({
          startOnLoad: false,
          fontFamily: "inherit",
          theme: isDark ? "dark" : "default",
        });
        const result = await mermaid.render(id, chart);
        if (isCurrent) {
          setSvg(result.svg);
          setHasFailed(false);
        }
      } catch (error) {
        console.error("Unable to draw the diagram", error);
        if (isCurrent) {
          setHasFailed(true);
        }
      }
    }

    draw();

    return () => {
      isCurrent = false;
    };
  }, [chart, id, isDark]);

  if (hasFailed) {
    return <pre>{chart}</pre>;
  }

  return (
    <div
      className="my-6 min-h-24 overflow-x-auto [&_svg]:mx-auto"
      // Mermaid sanitizes the chart, and charts only come from our MDX files.
      // biome-ignore lint/security/noDangerouslySetInnerHtml: rendered SVG
      dangerouslySetInnerHTML={{ __html: svg ?? "" }}
    />
  );
}
