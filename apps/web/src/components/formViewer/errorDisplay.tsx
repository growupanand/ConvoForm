"use client";

import { cn } from "@/lib/utils";
import { DAILY_RESPONSE_LIMIT_MESSAGE } from "@convoform/common";
import { Button } from "@convoform/ui";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useFormContext } from "./formContext";
import { getButtonChromeClasses } from "./formDesignStyles";

interface ErrorDisplayProps {
  error: Error;
  onRetry: () => void;
  fontColor?: string;
}

/**
 * Displays a user-friendly error message when conversation errors occur
 * Handles rate limit errors with specific messaging
 */
export function ErrorDisplay({ error, onRetry, fontColor }: ErrorDisplayProps) {
  const { t, currentFormDesign } = useFormContext();

  // Check if this looks like a rate limit error
  const isRateLimitError =
    error.message.includes("rate limit") ||
    error.message.includes("Rate limit") ||
    error.message.includes("429") ||
    error.message.includes("Too Many Requests");

  const kind = error.message.includes(DAILY_RESPONSE_LIMIT_MESSAGE)
    ? "dailyLimit"
    : isRateLimitError
      ? "rateLimit"
      : null;

  const title = t(kind ? `error.${kind}Title` : "error.title");
  const message = t(kind ? `error.${kind}Message` : "error.message");

  return (
    <div
      className="flex flex-col items-center justify-center h-full w-full p-8 text-center"
      style={{ color: fontColor }}
    >
      <div className="flex flex-col items-center gap-6 max-w-md">
        <div className="p-4 rounded-full bg-destructive/10">
          <AlertCircle className="h-12 w-12 text-destructive" />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-semibold">{title}</h2>
          <p className="text-muted-foreground">{message}</p>
        </div>

        {/* Trying again can only work tomorrow. */}
        {kind !== "dailyLimit" && (
          <Button
            onClick={onRetry}
            variant="outline"
            size="lg"
            className={cn(
              "gap-2",
              ...getButtonChromeClasses(currentFormDesign.theme),
            )}
          >
            <RefreshCw className="h-4 w-4" />
            {t("common.tryAgain")}
          </Button>
        )}

        {/* Show technical error in development */}
        {process.env.NODE_ENV === "development" && (
          <details className="text-xs text-muted-foreground mt-4 max-w-full">
            <summary className="cursor-pointer">Technical details</summary>
            <pre className="mt-2 p-2 bg-muted rounded text-left overflow-auto max-w-full">
              {error.message}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
}
