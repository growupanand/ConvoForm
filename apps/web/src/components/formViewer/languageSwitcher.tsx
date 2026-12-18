"use client";

import { cn } from "@/lib/utils";
import { getLanguageNativeName } from "@convoform/db/src/schema/forms/languages";
import { Languages } from "lucide-react";
import { useFormContext } from "./formContext";
import { getAccentSwitcherActiveClasses } from "./formDesignStyles";

/**
 * Respondent language switcher. Visible only for forms with more than one
 * enabled language. Disabled while a question is streaming so a switch cannot
 * race an answer submission.
 */
export function LanguageSwitcher() {
  const {
    languages,
    language,
    setLanguage,
    convoFormHook,
    t,
    currentFormDesign,
    currentSection,
  } = useFormContext();

  const isWelcomeScreen =
    (currentSection as string) === "" ||
    currentSection === "landing-screen" ||
    currentSection === "default-screen";

  if (languages.length < 2 || convoFormHook.conversation || !isWelcomeScreen) {
    return null;
  }

  const isBusy =
    convoFormHook.chatStatus === "streaming" ||
    convoFormHook.chatStatus === "submitted";

  return (
    <div
      role="group"
      aria-label={t("language.switcherLabel")}
      className="absolute end-3 top-3 z-20 flex items-center gap-1 rounded-full border bg-background/85 p-1 shadow-sm backdrop-blur"
    >
      <Languages
        aria-hidden="true"
        className="ms-1.5 size-3.5 text-muted-foreground"
      />
      {languages.map((code) => {
        const isActive = code === language;
        const nativeName = getLanguageNativeName(code);

        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={isActive}
            aria-label={t("language.changeTo", { language: nativeName })}
            title={nativeName}
            disabled={isBusy || isActive}
            onClick={() => void setLanguage(code)}
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
              isActive &&
                getAccentSwitcherActiveClasses(currentFormDesign.theme),
              !isActive &&
                "text-muted-foreground hover:bg-muted hover:text-foreground",
              "disabled:cursor-default disabled:opacity-80",
            )}
          >
            {nativeName}
          </button>
        );
      })}
    </div>
  );
}
