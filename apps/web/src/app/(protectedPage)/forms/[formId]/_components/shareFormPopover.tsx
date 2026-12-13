"use client";

import { CopyLinkButton } from "@/components/common/copyLinkButton";
import { useCopyFormShareLink } from "@/hooks/useCopyFormShareLink";
import { appendQueryParams, getFormSubmissionLink } from "@/lib/url";
import type { Form } from "@convoform/db/src/schema";
import {
  Button,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@convoform/ui";
import { Share2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

type Props = {
  form: Pick<Form, "id" | "hiddenFields">;
};

/**
 * Copies the plain form link or builds a link with the declared hidden fields
 * filled in. Values live only in this component; they are never saved.
 */
export function ShareFormPopover({ form }: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const hiddenFields = form.hiddenFields ?? [];
  const plainLink = getFormSubmissionLink(form.id);
  const settingsHref = `/forms/${form.id}/settings#hidden-fields`;

  const activeParams = useMemo(() => {
    const params = new URLSearchParams();
    for (const name of hiddenFields) {
      const value = values[name]?.trim();
      if (value) {
        params.set(name, value);
      }
    }
    return params;
  }, [hiddenFields, values]);

  const composedLink = useMemo(
    () => appendQueryParams(plainLink, activeParams),
    [activeParams, plainLink],
  );

  const paramsPreview = activeParams.toString();
  const handleCopy = useCopyFormShareLink(form.id);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline">
          <Share2 className="me-2 size-4" />
          Share
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-labelledby="share-form-title"
        aria-describedby="share-form-description"
        collisionPadding={16}
        className="max-h-[var(--radix-popover-content-available-height)] w-[calc(100vw-2rem)] max-w-sm space-y-4 overflow-y-auto overscroll-contain"
      >
        <div className="space-y-1">
          <p id="share-form-title" className="text-base font-semibold">
            Share form
          </p>
          <p
            id="share-form-description"
            className="text-xs text-muted-foreground"
          >
            {hiddenFields.length > 0
              ? "Copy this link, or fill in a hidden field to tag it."
              : "Copy this link to share the form."}
          </p>
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="form-share-link"
            className="text-xs font-medium text-muted-foreground"
          >
            Share link
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id="form-share-link"
              readOnly
              value={composedLink}
              className="truncate font-mono text-xs"
              title={composedLink}
              onFocus={(event) => event.currentTarget.select()}
            />
            <CopyLinkButton
              label="Copy share link"
              size="icon"
              onCopy={() => handleCopy(composedLink)}
            />
          </div>
          {paramsPreview && (
            <p className="break-all font-mono text-xs text-muted-foreground">
              ?{paramsPreview}
            </p>
          )}
        </div>

        {hiddenFields.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Add hidden fields in{" "}
            <Link
              href={settingsHref}
              className="font-medium underline underline-offset-4 hover:text-foreground"
            >
              Settings
            </Link>{" "}
            to tag submissions.
          </p>
        ) : (
          <div
            role="group"
            aria-labelledby="share-hidden-fields-heading"
            className="space-y-2"
          >
            <div className="flex items-center justify-between gap-3">
              <p
                id="share-hidden-fields-heading"
                className="text-sm font-medium"
              >
                Hidden fields (optional)
              </p>
              <Link
                href={settingsHref}
                className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Manage
              </Link>
            </div>
            <div className="space-y-2">
              {hiddenFields.map((name) => (
                <div key={name} className="grid gap-1.5">
                  <Label
                    htmlFor={`hidden-field-${name}`}
                    className="font-mono text-xs text-muted-foreground"
                  >
                    {name}
                  </Label>
                  <Input
                    id={`hidden-field-${name}`}
                    value={values[name] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [name]: event.target.value,
                      }))
                    }
                    placeholder={name}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              These values only build the link. Anyone with the link can change
              them, so treat them as a hint, not proof of who sent the response.
            </p>
          </div>
        )}

        {hiddenFields.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Need many links?{" "}
            <Link
              href={`/forms/${form.id}/settings#bulk-share-links`}
              className="font-medium underline underline-offset-4 hover:text-foreground"
            >
              Generate in bulk
            </Link>
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
