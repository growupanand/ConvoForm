"use client";

import { cn } from "@/lib/utils";
import { useState } from "react";

/** The seven presets the form editor ships, with its exact colours. */
const themes = [
  { name: "Default", bg: "#F9FAFB", font: "#020817", button: "#020817" },
  { name: "Slate", bg: "#F8FAFC", font: "#0F172A", button: "#0F172A" },
  { name: "Ocean", bg: "#F0F9FF", font: "#082F49", button: "#075985" },
  { name: "Forest", bg: "#F0FDF4", font: "#052E16", button: "#166534" },
  { name: "Sunset", bg: "#FFF7ED", font: "#431407", button: "#9A3412" },
  { name: "Rose", bg: "#FFF1F2", font: "#4C0519", button: "#9F1239" },
  { name: "Sand", bg: "#FAF8F5", font: "#292524", button: "#57534E" },
] as const;

const shapes = [
  { name: "Square", radius: 2 },
  { name: "Rounded", radius: 10 },
  { name: "Pill", radius: 999 },
] as const;

export function ThemeSwitcher() {
  const [themeIndex, setThemeIndex] = useState(3);
  const [shapeIndex, setShapeIndex] = useState(1);
  const theme = themes[themeIndex] ?? themes[0];
  const radius = shapes[shapeIndex]?.radius ?? 10;

  return (
    <div className="overflow-hidden rounded-3xl border border-marketing-hair">
      <div
        className="grid min-h-[22rem] content-center gap-5 px-6 py-10 transition-colors duration-300 sm:px-12"
        style={{ backgroundColor: theme.bg, color: theme.font }}
      >
        <p className="font-body text-sm opacity-80">Type of space</p>
        <p className="font-body text-2xl font-medium leading-tight sm:text-3xl">
          Nice to meet you, Priya. What kind of space are we designing?
        </p>
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {["Home", "Office", "Café or shop", "Something else"].map((label) => (
            <li
              key={label}
              className="px-5 py-3 font-body font-medium text-white transition-[background-color,border-radius] duration-300"
              style={{ backgroundColor: theme.button, borderRadius: radius }}
            >
              {label}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-5 border-t border-marketing-hair bg-marketing-paper p-5 sm:p-7">
        <fieldset>
          <legend className="font-body text-sm text-marketing-text">
            Theme
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {themes.map((item, index) => (
              <button
                key={item.name}
                type="button"
                aria-pressed={index === themeIndex}
                onClick={() => setThemeIndex(index)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 font-body text-sm font-medium transition-colors duration-150",
                  index === themeIndex
                    ? "border-marketing-ink bg-marketing-mist"
                    : "border-marketing-hair hover:border-marketing-blue-600",
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-4 rounded-full"
                  style={{ backgroundColor: item.button }}
                />
                {item.name}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-body text-sm text-marketing-text">
            Corners
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {shapes.map((item, index) => (
              <button
                key={item.name}
                type="button"
                aria-pressed={index === shapeIndex}
                onClick={() => setShapeIndex(index)}
                className={cn(
                  "min-h-11 border px-4 font-body text-sm font-medium transition-colors duration-150",
                  index === shapeIndex
                    ? "border-marketing-ink bg-marketing-mist"
                    : "border-marketing-hair hover:border-marketing-blue-600",
                )}
                style={{ borderRadius: item.radius }}
              >
                {item.name}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}
