"use client";

import { IconSwap } from "@/components/common/iconSwap";
import { Button } from "@convoform/ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@convoform/ui";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

type Props = {
  /** Used as the accessible name; the tooltip shows the same text. */
  label: string;
  onCopy: () => boolean | Promise<boolean>;
  size?: "xs" | "sm" | "icon";
};

export const CopyLinkButton = ({ label, onCopy, size = "xs" }: Props) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);

  const handleClick = async () => {
    try {
      const result = await onCopy();
      if (result === false) return;
      setCopied(true);
    } catch {
      // Copy failures are surfaced by the caller next to the action.
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={size}
          onClick={handleClick}
          aria-label={copied ? "Copied" : label}
        >
          <IconSwap
            state={copied ? "b" : "a"}
            first={<Copy className="h-4 w-4" />}
            second={<Check className="h-4 w-4" />}
          />
          <span role="status" aria-live="polite" className="sr-only">
            {copied ? "Copied" : ""}
          </span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end">
        <p>{copied ? "Copied" : label}</p>
      </TooltipContent>
    </Tooltip>
  );
};
