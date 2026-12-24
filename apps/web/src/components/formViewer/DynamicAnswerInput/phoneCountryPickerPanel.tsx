"use client";

import { cn } from "@/lib/utils";
import {
  PHONE_COUNTRIES,
  POPULAR_PHONE_COUNTRY_CODES,
  type PhoneCountry,
  getPhoneCountry,
} from "@convoform/db/src/schema";
import { Check, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useFormContext } from "../formContext";

type Section = {
  key: string;
  title?: string;
  rows: PhoneCountry[];
};

type PhoneCountryPickerPanelProps = {
  selectedCode: string;
  onSelect: (countryCode: string) => void;
  onClose: () => void;
};

function buildSections(query: string): Section[] {
  const cleaned = query.trim().toLowerCase();

  if (!cleaned) {
    const popular = POPULAR_PHONE_COUNTRY_CODES.map(getPhoneCountry).filter(
      (country): country is PhoneCountry => Boolean(country),
    );
    const popularCodes = new Set(popular.map((country) => country.code));
    const rest = PHONE_COUNTRIES.filter(
      (country) => !popularCodes.has(country.code),
    );

    return [
      { key: "popular", title: "popular", rows: popular },
      { key: "all", title: "all", rows: rest },
    ];
  }

  const digitQuery = cleaned.replace(/^\+/, "").replace(/\D/g, "");
  const matches = PHONE_COUNTRIES.filter((country) => {
    const nameMatches = country.name.toLowerCase().includes(cleaned);
    const codeMatches = country.code.toLowerCase() === cleaned;
    const dialMatches =
      digitQuery.length > 0 && country.dialCode.includes(digitQuery);
    return nameMatches || codeMatches || dialMatches;
  }).sort((a, b) => {
    const rank = (country: PhoneCountry) => {
      if (digitQuery && country.dialCode === digitQuery) return 0;
      if (digitQuery && country.dialCode.startsWith(digitQuery)) return 1;
      if (country.name.toLowerCase().startsWith(cleaned)) return 2;
      return 3;
    };
    return rank(a) - rank(b) || a.name.localeCompare(b.name, "en");
  });

  return [{ key: "results", rows: matches }];
}

export function PhoneCountryPickerPanel({
  selectedCode,
  onSelect,
  onClose,
}: PhoneCountryPickerPanelProps) {
  const { t } = useFormContext();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const sections = useMemo(() => buildSections(query), [query]);

  const indexedSections = useMemo(() => {
    let index = -1;
    return sections.map((section) => ({
      ...section,
      rows: section.rows.map((country) => {
        index += 1;
        return { country, index };
      }),
    }));
  }, [sections]);

  const flatCountries = useMemo(
    () =>
      indexedSections.flatMap((section) =>
        section.rows.map(({ country }) => country),
      ),
    [indexedSections],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!flatCountries[activeIndex]) return;
    document
      .getElementById(`${baseId}-option-${activeIndex}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, baseId, flatCountries]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        Math.min(current + 1, Math.max(flatCountries.length - 1, 0)),
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const country = flatCountries[activeIndex];
      if (country) {
        onSelect(country.code);
        onClose();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div className="flex min-h-0 flex-col">
      <div className="relative border-b border-border p-2">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            flatCountries[activeIndex]
              ? `${baseId}-option-${activeIndex}`
              : undefined
          }
          aria-label={t("group.phone.searchAria")}
          placeholder={t("group.phone.searchPlaceholder")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-8 text-sm text-foreground outline-hidden transition-colors placeholder:text-muted-foreground focus-visible:border-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
        {query && (
          <button
            type="button"
            aria-label={t("group.phone.clearSearch")}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-emphasis hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <div
        id={listboxId}
        role="listbox"
        aria-label={t("group.phone.countriesAria")}
        className="max-h-[300px] overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]"
      >
        {flatCountries.length === 0 ? (
          <p className="px-2.5 py-6 text-center text-sm text-muted-foreground">
            {t("group.phone.noResults", { query })}
          </p>
        ) : (
          indexedSections.map((section) => (
            <div key={section.key}>
              {section.title && (
                <p className="px-2.5 pb-1 pt-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  {t(
                    section.title === "popular"
                      ? "group.phone.popular"
                      : "group.phone.allCountries",
                  )}
                </p>
              )}
              {section.rows.map(({ country, index }) => {
                const active = index === activeIndex;
                const selected = selectedCode === country.code;

                return (
                  <button
                    key={country.code}
                    id={`${baseId}-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={-1}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onSelect(country.code);
                      onClose();
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                      active
                        ? "bg-emphasis text-emphasis-foreground"
                        : "text-foreground",
                      selected && "font-medium",
                    )}
                  >
                    <span
                      aria-hidden
                      className="w-5 shrink-0 text-center text-base leading-none"
                    >
                      {country.flag}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {country.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-normal tabular-nums text-muted-foreground">
                      +{country.dialCode}
                    </span>
                    {selected && (
                      <Check
                        aria-hidden
                        className="size-4 shrink-0 text-foreground"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>

      <div className="hidden items-center justify-center border-t border-border px-3 py-2 text-center font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground sm:flex">
        {t("group.phone.keyboardHint")}
      </div>
    </div>
  );
}
