"use client";

import { GoogleSheetPicker } from "@/components/googleSheetPicker";
import { usePermission } from "@/contexts/OrganizationRoleContext";
import { api } from "@/trpc/react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  toast,
} from "@convoform/ui";
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function SpreadsheetSourceSettings({ formId }: { formId: string }) {
  const canManage = usePermission({ integration: ["manage"] });
  const { data, isLoading, refetch } = api.spreadsheet.getForForm.useQuery(
    { formId },
    { refetchOnWindowFocus: true },
  );

  const retryMutation = api.spreadsheet.retryFailedSyncs.useMutation({
    onSuccess: async (result) => {
      if (result.failed > 0) {
        toast.error(
          `${result.failed} conversation${result.failed === 1 ? "" : "s"} still could not be written.`,
        );
      } else {
        toast.success(
          `Wrote ${result.succeeded} conversation${result.succeeded === 1 ? "" : "s"} to the sheet.`,
        );
      }
      await refetch();
    },
  });

  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    setIsDownloading(true);

    try {
      const response = await fetch(`/api/forms/${formId}/spreadsheet/download`);

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          body?.error ?? "Could not build the filled Excel file.",
        );
      }

      const blob = await response.blob();
      const fileName =
        fileNameFromContentDisposition(
          response.headers.get("Content-Disposition"),
        ) ?? "filled-spreadsheet.xlsx";
      const conversationCount = Number(
        response.headers.get("X-ConvoForm-Conversation-Count") ?? "0",
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      toast.success(
        `Downloaded ${conversationCount} conversation${conversationCount === 1 ? "" : "s"}.`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not download the filled Excel file.",
      );
    } finally {
      setIsDownloading(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Skeleton className="size-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
        </CardHeader>
      </Card>
    );
  }

  if (!data) return null;

  const isGoogleSheet = data.sourceType === "google_sheet";
  const hasFailures = data.failedSyncs.length > 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-4">
            <div
              className={`rounded-full p-2 ${
                isGoogleSheet ? "bg-green-100" : "bg-blue-100"
              }`}
            >
              <FileSpreadsheet
                className={`size-6 ${
                  isGoogleSheet ? "text-green-600" : "text-blue-600"
                }`}
              />
            </div>
            <div>
              <CardTitle>Spreadsheet source</CardTitle>
              <CardDescription>
                {isGoogleSheet
                  ? `${data.spreadsheetName || "Google Sheet"} · ${data.tabTitle}`
                  : data.excelFileName}
              </CardDescription>
            </div>
          </div>
          <Badge variant={isGoogleSheet ? "customSuccess" : "customInfo"}>
            {isGoogleSheet ? "Live sync" : "Excel copy"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>
            {data.selectedColumnCount} mapped column
            {data.selectedColumnCount === 1 ? "" : "s"}
          </span>
          <span>Header row {data.headerRow}</span>
          {isGoogleSheet && data.spreadsheetId && (
            <a
              href={`https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-green-700 hover:underline"
            >
              Open Google Sheet
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>

        {isGoogleSheet ? (
          <>
            {!data.hasGoogleConnection && (
              <Alert>
                <AlertTitle>Google Sheets is disconnected</AlertTitle>
                <AlertDescription className="space-y-2">
                  <p>
                    The Google account used to create this form is no longer
                    connected, or its owner left the organization, so new rows
                    cannot be written.
                  </p>
                  {canManage && (
                    <Link
                      href="/settings/integrations"
                      className="text-sm font-medium underline"
                    >
                      Reconnect Google Sheets
                    </Link>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {hasFailures ? (
              <Alert variant="destructive">
                <AlertTitle>
                  {data.failedSyncs.length} conversation
                  {data.failedSyncs.length === 1 ? "" : "s"} could not be
                  written
                </AlertTitle>
                <AlertDescription className="space-y-3">
                  <p>{data.lastSyncError ?? data.failedSyncs[0]?.error}</p>
                  <ul className="list-disc space-y-1 ps-4 text-sm">
                    {data.failedSyncs.map((sync) => (
                      <li key={sync.id}>
                        <span className="font-medium">
                          {sync.conversationName}
                        </span>
                        {sync.error ? ` — ${sync.error}` : ""}
                      </li>
                    ))}
                  </ul>
                  {canManage && !data.hasGoogleConnection && (
                    // ConvoForm can only open sheets that a person has picked,
                    // so someone new has to pick this one before a retry works.
                    <GoogleSheetPicker
                      label="Select this sheet"
                      onSelect={(id) => {
                        if (id === data.spreadsheetId) {
                          retryMutation.mutate({ formId });
                        } else {
                          toast.error(
                            "Select the sheet this form was made from.",
                          );
                        }
                      }}
                    />
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => retryMutation.mutate({ formId })}
                    disabled={retryMutation.isPending || !canManage}
                  >
                    {retryMutation.isPending ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-2 size-4" />
                    )}
                    Retry failed rows
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <p className="text-sm text-muted-foreground">
                Finished conversations are appended automatically, only in the
                mapped columns. The header row and all other columns are left
                unchanged.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              If a column header changes in the sheet, writing stops and the
              failure appears here until the header is restored.
            </p>
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              The uploaded workbook stays unchanged. Download a copy with one
              row per finished conversation in the mapped columns.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={handleDownload}
              disabled={isDownloading}
            >
              {isDownloading ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Download className="mr-2 size-4" />
              )}
              Download filled Excel
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function fileNameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/filename="([^"]+)"/i);
  return match?.[1] ?? null;
}
