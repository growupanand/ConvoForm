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
  getSampleHiddenFieldValues,
} from "@convoform/db/src/schema/forms/hiddenFieldPlaceholders";
import {
  Button,
  Input,
  Popover,
  PopoverAnchor,
  PopoverContent,
  Textarea,
} from "@convoform/ui";
import { Plus } from "lucide-react";
import Link from "next/link";
import { type Ref, useId, useLayoutEffect, useRef, useState } from "react";

type TextElement = HTMLInputElement | HTMLTextAreaElement;

type Props = {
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
    if (next.text === value) {
      getTextElement()?.focus();
      getTextElement()?.setSelectionRange(next.caret, next.caret);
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

  const textProps = {
    id,
    name,
    ref,
    value,
    placeholder,
    "aria-invalid": invalid,
    "aria-describedby":
      [describedBy, placeholders.length > 0 && previewId]
        .filter(Boolean)
        .join(" ") || undefined,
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
        <div ref={containerRef} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {multiline ? <Textarea {...textProps} /> : <Input {...textProps} />}
          </div>
          <Button
            ref={buttonRef}
            type="button"
            variant="outline"
            size="sm"
            className="h-10 shrink-0 px-2 text-xs"
            aria-label="Field: insert a hidden field"
            aria-haspopup={hasNoHiddenFields ? "dialog" : "listbox"}
            aria-expanded={isOpen}
            // Keep the cursor in the text box when the button is clicked.
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleButtonClick}
          >
            <Plus className="me-1 size-3.5" />
            Field
          </Button>
        </div>
      </PopoverAnchor>

      <PopoverContent
        ref={contentRef}
        align="start"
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
                  "block w-full truncate rounded-sm text-start px-2 py-1.5 font-mono text-xs",
                  index === activeIndex && "bg-accent text-accent-foreground",
                )}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleInsert(option)}
              >
                {option}
              </button>
            ))}
          </div>
        )}
      </PopoverContent>

      {placeholders.length > 0 && (
        <div id={previewId} className="mt-1.5 space-y-1 text-xs">
          <p className="whitespace-pre-line break-words text-muted-foreground">
            <span className="font-medium">Preview:</span>{" "}
            {fillHiddenFieldPlaceholders(
              value,
              hiddenFields,
              getSampleHiddenFieldValues(hiddenFields),
            )}
          </p>
          {unknownPlaceholders.map((item) => (
            <p key={item.name} className="break-words text-amber-700">
              <code>{`{{${item.name}}}`}</code> isn&apos;t a hidden field, so
              its value will never show.
            </p>
          ))}
        </div>
      )}
    </Popover>
  );
}
