"use client";

import { trackFormShare } from "@/lib/analytics/trackFormShare";
import { downloadCsv } from "@/lib/csv";
import { pluralize } from "@/lib/pluralize";
import { readShareLinkFile } from "@/lib/shareLinkFile";
import {
  FORM_LINK_COLUMN_KEY,
  MAX_SHARE_LINK_ROWS,
  type ShareLinkTable,
  buildShareLinkCsv,
  buildShareLinkTemplate,
  planShareLinks,
  shareLinksFileName,
} from "@/lib/shareLinks";
import { getFormSubmissionLink } from "@/lib/url";
import { api } from "@/trpc/react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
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
  FileSpreadsheet,
  FileUp,
  Info,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { BulkShareLinksPlanSummary } from "./bulkShareLinksPlanSummary";
import { BulkShareLinksPreview } from "./bulkShareLinksPreview";

type Props = {
  formId: string;
};

type FileState =
  | { status: "idle" }
  | { status: "reading"; fileName: string }
  | { status: "ready"; fileName: string; table: ShareLinkTable }
  | { status: "error"; fileName: string; message: string };

export function BulkShareLinksSettings({ formId }: Readonly<Props>) {
  const { data: form, isLoading } = api.form.getOne.useQuery({ id: formId });
  const [fileState, setFileState] = useState<FileState>({ status: "idle" });
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hiddenFields = form?.hiddenFields ?? [];
  const formUrl = getFormSubmissionLink(formId);
  const isReading = fileState.status === "reading";

  const plan = useMemo(() => {
    if (fileState.status !== "ready") {
      return null;
    }

    return planShareLinks({
      table: fileState.table,
      hiddenFields,
      formUrl,
    });
  }, [fileState, hiddenFields, formUrl]);

  const linkCount = plan?.rows.filter((row) => row.link !== "").length ?? 0;
  const linkColumnLabel =
    plan?.columns.find((column) => column.sourceIndex === null)?.label ??
    FORM_LINK_COLUMN_KEY;

  const handleFile = async (file: File) => {
    setFileState({ status: "reading", fileName: file.name });

    try {
      const table = await readShareLinkFile(file);
      setFileState({ status: "ready", fileName: file.name, table });
    } catch (error) {
      setFileState({
        status: "error",
        fileName: file.name,
        message:
          error instanceof Error
            ? error.message
            : "Could not read this file. Try another file.",
      });
    }
  };

  const handleDownload = () => {
    if (!form || !plan || linkCount === 0) {
      return;
    }

    const { headers, rows } = buildShareLinkCsv(plan);
    downloadCsv({
      filename: shareLinksFileName(form.name, "share-links"),
      headers,
      rows,
    });
    trackFormShare("bulk_download", formId, { linkCount });
    toast.success(`Downloaded a CSV with ${pluralize(rows.length, "row")}.`);
  };

  const handleTemplate = () => {
    if (!form || hiddenFields.length === 0) {
      return;
    }

    downloadCsv({
      filename: shareLinksFileName(form.name, "hidden-fields-template"),
      headers: buildShareLinkTemplate(hiddenFields),
      rows: [],
    });
    toast.success("Downloaded the hidden fields template.");
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full max-w-md" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!form) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">
          Bulk share links
        </CardTitle>
        <CardDescription>
          Make one link per row from a CSV or Excel (.xlsx) file. Your columns
          are kept and a {linkColumnLabel} column is added to the download.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              void handleFile(file);
            }
          }}
        />

        {hiddenFields.length === 0 ? (
          <div className="space-y-3">
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              Add at least one hidden field above. Then upload a file with one
              column per hidden field, and every row can get its own link.
            </p>
            <Button variant="outline" size="sm" asChild>
              <a href="#hidden-fields">Go to hidden fields</a>
            </Button>
          </div>
        ) : (
          <>
            {fileState.status === "error" && (
              <Alert variant="destructive">
                <AlertTitle>Could not read {fileState.fileName}</AlertTitle>
                <AlertDescription>{fileState.message}</AlertDescription>
              </Alert>
            )}

            {fileState.status === "ready" && plan ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {fileState.fileName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {pluralize(plan.summary.rowCount, "data row")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="mr-1 size-4" />
                      Replace
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setFileState({ status: "idle" })}
                    >
                      <X className="mr-1 size-4" />
                      Remove
                    </Button>
                  </div>
                </div>

                <BulkShareLinksPlanSummary
                  plan={plan}
                  hiddenFields={hiddenFields}
                  onDownloadTemplate={handleTemplate}
                />

                <BulkShareLinksPreview
                  formId={formId}
                  plan={plan}
                  linkColumnLabel={linkColumnLabel}
                />

                <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">
                    The download keeps every column and adds{" "}
                    <span className="font-mono">{linkColumnLabel}</span> at the
                    end.
                  </p>
                  <Button
                    type="button"
                    className="w-full sm:w-auto"
                    onClick={handleDownload}
                    disabled={linkCount === 0}
                  >
                    <Download className="mr-2 size-4" />
                    Download CSV with links
                  </Button>
                </div>
              </>
            ) : (
              <div
                onDragEnter={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={(event) => {
                  const nextTarget = event.relatedTarget;
                  if (
                    !(nextTarget instanceof Node) ||
                    !event.currentTarget.contains(nextTarget)
                  ) {
                    setIsDragging(false);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDragging(false);
                  const file = event.dataTransfer.files?.[0];
                  if (file) {
                    void handleFile(file);
                  }
                }}
                aria-busy={isReading}
                className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-6 text-center transition-colors ${
                  isDragging ? "border-primary bg-primary/5" : "border-border"
                }`}
              >
                <div className="flex size-10 items-center justify-center rounded-full bg-blue-100">
                  {isReading ? (
                    <Loader2 className="size-5 animate-spin text-blue-600" />
                  ) : (
                    <FileUp className="size-5 text-blue-600" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Upload CSV or Excel (.xlsx)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    One column per hidden field in the first row.{" "}
                    <span className="font-mono">Advisor Code</span> matches{" "}
                    <span className="font-mono">advisor_code</span>. One row per
                    link. Excel (.xlsx) uses the first sheet. Up to{" "}
                    {MAX_SHARE_LINK_ROWS} rows.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isReading}
                  >
                    {isReading ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : (
                      <Upload className="mr-2 size-4" />
                    )}
                    {isReading ? "Reading…" : "Choose file"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleTemplate}
                    disabled={isReading}
                  >
                    <Download className="mr-2 size-4" />
                    Download template
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        <div className="flex gap-2 rounded-md bg-subtle p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            Your file is read in this browser and never uploaded. Links carry
            their hidden values in the URL, so treat them as attribution hints,
            not proof of identity.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
