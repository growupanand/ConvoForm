"use client";

import {
  type HiddenFieldQuery,
  filterHiddenFields,
  getHiddenFieldQuery,
  insertHiddenField,
} from "@/lib/hiddenFieldInsertion";
import { cn } from "@/lib/utils";
import {
  fillHiddenFieldPlaceholders,
  findHiddenFieldPlaceholders,
  findUnfinishedPlaceholder,
  getSampleHiddenFieldValues,
} from "@convoform/db/src/schema/forms/hiddenFieldPlaceholders";
import {
  Button,
  Input,
  Popover,
  PopoverAnchor,
  PopoverContent,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@convoform/ui";
import { CornerDownLeft, Plus } from "lucide-react";
import Link from "next/link";
import { type Ref, useId, useLayoutEffect, useRef, useState } from "react";

type TextElement = HTMLInputElement | HTMLTextAreaElement;

type Props = {
  /** Names the box in the insert button, e.g. "Insert hidden field in Title". */
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  ref?: Ref<any>;
  placeholder?: string;
  multiline?: boolean;
  formId: string;
  hiddenFields: string[];
  // Set by FormControl
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** `button` lists every field; `typing` filters by the text after `{{`. */
type Menu = { source: "button" } | ({ source: "typing" } & HiddenFieldQuery);

/**
 * Text box whose content can include `{{hidden_field}}` placeholders. Focus
 * stays in the box while the field list is open, so the cursor is never lost.
 */
export function HiddenFieldTextInput({
  label,
  value,
  onChange,
  onBlur,
  name,
  ref,
  placeholder,
  multiline = false,
  formId,
  hiddenFields,
  id,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: Props) {
  const listId = useId();
  const previewId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  // Null until the box is first used, so the button then inserts at the end.
  const selectionRef = useRef<{ start: number; end: number } | null>(null);
  const pendingCaretRef = useRef<number | null>(null);
  // Start of the `{{` whose list was closed with Escape.
  const dismissedStartRef = useRef<number | null>(null);
  // Kept after closing, so the list does not change during its exit animation.
  const [menu, setMenu] = useState<Menu>({ source: "button" });
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const options =
    menu.source === "typing"
      ? filterHiddenFields(hiddenFields, menu.query)
      : hiddenFields;
  const hasNoHiddenFields = hiddenFields.length === 0;
  const isOpen = isMenuOpen && (hasNoHiddenFields || options.length > 0);
  const activeOption = isOpen ? options[activeIndex] : undefined;
  const getOptionId = (option: string) => `${listId}-${option}`;

  // `Input` does not forward its ref, so look the element up.
  const getTextElement = () =>
    containerRef.current?.querySelector<TextElement>("input, textarea") ?? null;

  // Restore the cursor once React has written the inserted text to the box.
  useLayoutEffect(() => {
    const caret = pendingCaretRef.current;
    if (caret === null) return;
    pendingCaretRef.current = null;
    const element = getTextElement();
    element?.focus();
    element?.setSelectionRange(caret, caret);
  }, [value]);

  const openMenu = (nextMenu: Menu) => {
    setMenu(nextMenu);
    setIsMenuOpen(true);
    setActiveIndex(0);
  };

  const closeMenu = () => {
    if (isMenuOpen && menu.source === "typing") {
      dismissedStartRef.current = menu.start;
    }
    setIsMenuOpen(false);
  };

  const rememberSelection = (element: TextElement) => {
    const start = element.selectionStart ?? element.value.length;
    selectionRef.current = { start, end: element.selectionEnd ?? start };
  };

  const handleChange = (event: React.ChangeEvent<TextElement>) => {
    const element = event.currentTarget;
    rememberSelection(element);
    onChange(element.value);

    const query = getHiddenFieldQuery(
      element.value,
      element.selectionStart ?? element.value.length,
    );
    if (!query) {
      dismissedStartRef.current = null;
      setIsMenuOpen(false);
    } else if (dismissedStartRef.current !== query.start) {
      dismissedStartRef.current = null;
      openMenu({ source: "typing", ...query });
    }
  };

  const handleInsert = (hiddenField: string) => {
    const next = insertHiddenField(
      value,
      selectionRef.current ?? { start: value.length, end: value.length },
      hiddenField,
    );
    setIsMenuOpen(false);
    selectionRef.current = { start: next.caret, end: next.caret };

    // `insertText` is the only way to edit a text box that keeps Cmd/Ctrl+Z
    // working. It fires a normal input event, so `handleChange` saves the text.
    const element = getTextElement();
    element?.focus();
    element?.setSelectionRange(next.start, next.end);
    if (document.execCommand("insertText", false, next.inserted)) return;

    if (next.text === value) {
      element?.setSelectionRange(next.caret, next.caret);
      return;
    }
    pendingCaretRef.current = next.caret;
    onChange(next.text);
  };

  const handleButtonClick = () => {
    if (isOpen && menu.source === "button") {
      setIsMenuOpen(false);
      return;
    }
    if (!hasNoHiddenFields) {
      const element = getTextElement();
      const selection = selectionRef.current ?? {
        start: value.length,
        end: value.length,
      };
      element?.focus();
      element?.setSelectionRange(selection.start, selection.end);
    }
    openMenu({ source: "button" });
  };

  const handleKeyDown = (event: React.KeyboardEvent<TextElement>) => {
    // Enter confirms text in an IME, for example when typing Hindi.
    if (!isOpen || event.nativeEvent.isComposing) return;

    if (event.key === "Tab") {
      closeMenu();
      return;
    }
    if (activeOption === undefined) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const nextIndex = (activeIndex + step + options.length) % options.length;
      setActiveIndex(nextIndex);
      document
        .getElementById(getOptionId(options[nextIndex] ?? ""))
        ?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      handleInsert(activeOption);
    }
  };

  const keepOpenInsideBox = (event: Event) => {
    if (containerRef.current?.contains(event.target as Node)) {
      event.preventDefault();
    }
  };

  const placeholders = findHiddenFieldPlaceholders(value);
  const unknownPlaceholders = placeholders.filter(
    (item, index) =>
      !hiddenFields.includes(item.name) &&
      placeholders.findIndex((other) => other.name === item.name) === index,
  );

  // Wait for the list to close: until then the name is still being typed.
  const unfinishedPlaceholder = isOpen
    ? null
    : findUnfinishedPlaceholder(value);
  const hasPreview = placeholders.length > 0 || unfinishedPlaceholder !== null;
  const preview = fillHiddenFieldPlaceholders(
    value,
    hiddenFields,
    getSampleHiddenFieldValues(hiddenFields),
  );

  const textProps = {
    id,
    name,
    ref,
    value,
    placeholder,
    // Room for the insert button inside the box.
    className: cn(
      "pe-10",
      // Grows with its text, and a thin scrollbar stays clear of the button.
      multiline &&
        "field-sizing-content max-h-60 min-h-[58px] [scrollbar-width:thin]",
    ),
    "aria-invalid": invalid,
    "aria-describedby":
      [describedBy, hasPreview && previewId].filter(Boolean).join(" ") ||
      undefined,
    "aria-autocomplete": "list" as const,
    "aria-controls": isOpen ? listId : undefined,
    "aria-activedescendant":
      activeOption === undefined ? undefined : getOptionId(activeOption),
    onChange: handleChange,
    onKeyDown: handleKeyDown,
    onSelect: (event: React.SyntheticEvent<TextElement>) => {
      const element = event.currentTarget;
      rememberSelection(element);
      // The cursor left the `{{` that opened the list.
      if (
        isMenuOpen &&
        menu.source === "typing" &&
        getHiddenFieldQuery(element.value, element.selectionStart ?? 0)
          ?.start !== menu.start
      ) {
        setIsMenuOpen(false);
      }
    },
    onBlur: (event: React.FocusEvent<TextElement>) => {
      const next = event.relatedTarget;
      if (
        !contentRef.current?.contains(next) &&
        !containerRef.current?.contains(next)
      ) {
        setIsMenuOpen(false);
      }
      onBlur?.();
    },
  };

  return (
    <Popover open={isOpen} onOpenChange={(open) => !open && closeMenu()}>
      <PopoverAnchor asChild>
        <div ref={containerRef} className="relative">
          {multiline ? <Textarea {...textProps} /> : <Input {...textProps} />}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                ref={buttonRef}
                type="button"
                variant="ghost"
                size="icon"
                className="absolute end-1.5 top-1.5 size-7 rounded-sm text-muted-foreground focus-visible:ring-offset-0 aria-expanded:bg-emphasis aria-expanded:text-emphasis-foreground"
                aria-label={`Insert hidden field in ${label}`}
                aria-haspopup={hasNoHiddenFields ? "dialog" : "listbox"}
                aria-expanded={isOpen}
                // Keep the cursor in the text box when the button is clicked.
                onMouseDown={(event) => event.preventDefault()}
                onClick={handleButtonClick}
              >
                <Plus className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" align="end">
              Insert hidden field, or type {"{{"}
            </TooltipContent>
          </Tooltip>
        </div>
      </PopoverAnchor>

      <PopoverContent
        ref={contentRef}
        // Open under whatever asked for the list: the icon or the typed text.
        align={menu.source === "button" ? "end" : "start"}
        role={hasNoHiddenFields ? "dialog" : "presentation"}
        aria-label={hasNoHiddenFields ? "Hidden fields" : undefined}
        className={cn("w-64", hasNoHiddenFields ? "p-3" : "p-1")}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          // Typing keeps focus in the box; the button moves it to the link.
          if (hasNoHiddenFields && menu.source === "button") {
            linkRef.current?.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // Focus is lost when the focused link unmounts.
          if (hasNoHiddenFields && document.activeElement === document.body) {
            buttonRef.current?.focus();
          }
        }}
        onInteractOutside={keepOpenInsideBox}
      >
        {hasNoHiddenFields ? (
          <p id={listId} className="text-xs text-muted-foreground">
            This form has no hidden fields yet.{" "}
            <Link
              ref={linkRef}
              href={`/forms/${formId}/settings#hidden-fields`}
              className="font-medium underline underline-offset-4 hover:text-foreground"
            >
              Add hidden fields
            </Link>{" "}
            to show values from the link here.
          </p>
        ) : (
          <div
            id={listId}
            role="listbox"
            aria-label="Hidden fields"
            className="max-h-56 overflow-y-auto"
          >
            {options.map((option, index) => (
              <button
                type="button"
                key={option}
                id={getOptionId(option)}
                role="option"
                tabIndex={-1}
                aria-selected={index === activeIndex}
                className={cn(
                  "flex w-full items-start gap-2 rounded-sm px-2 py-1.5 text-start font-mono text-xs",
                  index === activeIndex &&
                    "bg-emphasis text-emphasis-foreground",
                )}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleInsert(option)}
              >
                <span className="min-w-0 flex-1 break-all">{option}</span>
                {/* Marks the active row without relying on its faint fill. */}
                <CornerDownLeft
                  aria-hidden="true"
                  className={cn(
                    "mt-px size-3.5 shrink-0",
                    index !== activeIndex && "invisible",
                  )}
                />
              </button>
            ))}
          </div>
        )}
      </PopoverContent>

      <div id={previewId} className="text-xs">
        {hasPreview && (
          <p className="mt-1.5 whitespace-pre-line break-words text-muted-foreground">
            <span className="font-medium">Preview:</span>{" "}
            {preview.trim() ? preview : "(blank)"}
          </p>
        )}
        {/* Always mounted, so screen readers announce warnings as they appear. */}
        <div aria-live="polite" className="text-amber-700">
          {unknownPlaceholders.map((item) => (
            <p key={item.name} className="mt-1 break-words">
              <code>{`{{${item.name}}}`}</code> isn&apos;t a hidden field, so
              its value will never show.
            </p>
          ))}
          {unfinishedPlaceholder !== null && (
            <p className="mt-1 break-words">
              <code>{unfinishedPlaceholder}</code> isn&apos;t closed. Add{" "}
              <code>{"}}"}</code> after the field name to show its value.
            </p>
          )}
        </div>
      </div>
      <div aria-live="polite" className="sr-only">
        {activeOption !== undefined &&
          `${options.length} hidden ${options.length === 1 ? "field" : "fields"}. Use the arrow keys to choose and Enter to insert.`}
      </div>
    </Popover>
  );
}
