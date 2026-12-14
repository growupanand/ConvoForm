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
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
  Skeleton,
  toast,
} from "@convoform/ui";
import {
  Check,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Lock,
  Share2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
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

export function BulkShareLinksPage({ formId }: Readonly<Props>) {
  const { data: form, isLoading } = api.form.getOne.useQuery({ id: formId });
  const [fileState, setFileState] = useState<FileState>({ status: "idle" });
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hiddenFields = form?.hiddenFields ?? [];
  const formUrl = getFormSubmissionLink(formId);
  const isReading = fileState.status === "reading";
  const isReady = fileState.status === "ready";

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

  const selectFile = () => fileInputRef.current?.click();

  const handleFile = async (file: File) => {
    if (isReading) return;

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

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  if (isLoading) {
    return <BulkShareLinksPageSkeleton />;
  }

  if (!form) {
    return null;
  }

  if (hiddenFields.length === 0) {
    return <NoHiddenFieldsCard formId={formId} />;
  }

  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside
          className={`flex h-full flex-col border-b bg-muted/20 p-5 xl:border-b-0 xl:border-r ${
            fileState.status === "ready" ? "hidden xl:flex" : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                isReady
                  ? "bg-green-100 text-green-700"
                  : "bg-blue-100 text-blue-700"
              }`}
            >
              {isReady ? <Check className="size-3.5" /> : "1"}
            </span>
            <h3 className="text-sm font-semibold">Prepare your file</h3>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Start from the template or use your own file. The first row should
            name each hidden field.
          </p>

          <div className="mt-4 space-y-2">
            <p className="text-sm font-medium">Start from the template</p>
            <p className="text-xs text-muted-foreground">
              One column per hidden field. Fill one row per link.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={handleTemplate}
            >
              <Download className="mr-2 size-4" />
              Download CSV template
            </Button>
          </div>

          <Separator className="my-4" />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Hidden fields</p>
              <Link
                href={`/forms/${formId}/settings#hidden-fields`}
                className="text-xs font-medium underline underline-offset-4 hover:text-foreground"
              >
                Manage
              </Link>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {hiddenFields.map((field) => (
                <Badge
                  key={field}
                  variant="outline"
                  className="max-w-full font-mono text-xs"
                >
                  ?{field}
                </Badge>
              ))}
            </div>
          </div>

          <Separator className="my-4" />

          <ul className="space-y-1.5 text-xs text-muted-foreground">
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0" />
              CSV, TSV or Excel (.xlsx)
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0" />
              First row: one column per hidden field
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0" />
              Extra columns stay in the download
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0" />
              Up to {MAX_SHARE_LINK_ROWS.toLocaleString("en-IN")} rows
            </li>
          </ul>

          <div className="mt-auto pt-4">
            <div className="flex gap-2 rounded-md bg-background p-3 text-xs text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0" />
              <p>Files are read in your browser. Nothing is uploaded.</p>
            </div>
          </div>
        </aside>

        <section className="flex min-h-[420px] min-w-0 flex-col p-5">
          <div className="flex items-center gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
              2
            </span>
            <h3 className="text-sm font-semibold">Upload and download</h3>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Add one row per link. We add a{" "}
            <span className="font-mono">{linkColumnLabel}</span> column and keep
            the rest.
          </p>

          <input
            ref={fileInputRef}
            id="bulk-file-input"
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

          <p role="status" aria-live="polite" className="sr-only">
            {fileState.status === "ready"
              ? `${pluralize(linkCount, "link")} ready to download.`
              : fileState.status === "error"
                ? "The file could not be read."
                : ""}
          </p>

          {fileState.status === "error" && (
            <Alert variant="destructive" className="mt-4">
              <AlertTitle>Could not read {fileState.fileName}</AlertTitle>
              <AlertDescription>{fileState.message}</AlertDescription>
            </Alert>
          )}

          <div className="mt-4 flex flex-1 flex-col">
            {fileState.status === "ready" && plan ? (
              <div className="space-y-4 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-200">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {fileState.fileName}
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{pluralize(plan.summary.rowCount, "row")}</span>
                        <span
                          aria-hidden="true"
                          className="size-1 rounded-full bg-border"
                        />
                        <span className="flex items-center gap-1 text-green-600">
                          <Check className="size-3" />
                          Ready
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={selectFile}
                    >
                      <Upload className="mr-1 size-4" />
                      Change
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label="Remove file"
                      onClick={() => setFileState({ status: "idle" })}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </div>

                <BulkShareLinksPlanSummary
                  plan={plan}
                  linkCount={linkCount}
                  hiddenFields={hiddenFields}
                  onDownloadTemplate={handleTemplate}
                />

                <BulkShareLinksPreview
                  formId={formId}
                  plan={plan}
                  linkColumnLabel={linkColumnLabel}
                />

                <div className="space-y-2 border-t pt-4">
                  <Button
                    type="button"
                    className="w-full"
                    onClick={handleDownload}
                    disabled={linkCount === 0}
                  >
                    <Download className="mr-2 size-4" />
                    {linkCount > 0
                      ? `Download ${pluralize(linkCount, "link")} as CSV`
                      : "Download CSV"}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    Keeps every column and adds{" "}
                    <span className="font-mono">{linkColumnLabel}</span>.
                  </p>
                </div>
              </div>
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
                onDrop={handleDrop}
                aria-busy={isReading}
                className={`flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-6 text-center transition-colors ${
                  isDragging ? "border-blue-400 bg-blue-50/60" : "border-border"
                }`}
              >
                <div className="flex size-12 items-center justify-center rounded-full bg-blue-100">
                  {isReading ? (
                    <Loader2 className="size-5 animate-spin text-blue-600" />
                  ) : (
                    <FileUp className="size-5 text-blue-600" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    {isReading
                      ? "Reading your file…"
                      : "Drop your spreadsheet here"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isReading
                      ? "This only takes a moment."
                      : "or choose a file from your computer"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={selectFile}
                  disabled={isReading}
                >
                  {isReading ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 size-4" />
                  )}
                  {isReading ? "Reading…" : "Choose file"}
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>
    </Card>
  );
}

function NoHiddenFieldsCard({ formId }: { formId: string }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-4">
          <div className="rounded-full bg-blue-100 p-2">
            <Share2 className="size-5 text-blue-600" />
          </div>
          <div>
            <CardTitle>Add a hidden field first</CardTitle>
            <CardDescription>
              Bulk links fill hidden fields like{" "}
              <span className="font-mono">advisor_code</span> from each row. Add
              at least one to this form, then come back.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/forms/${formId}/settings#hidden-fields`}>
            Go to hidden fields
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function BulkShareLinksPageSkeleton() {
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4 border-b bg-muted/20 p-5 xl:border-b-0 xl:border-r">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-4 w-28" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-20" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <div className="min-w-0 p-5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-4 h-[280px] w-full" />
        </div>
      </div>
    </Card>
  );
}
