"use client";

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
  Input,
  Label,
} from "@convoform/ui";
import {
  ArrowRight,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { GoogleSheetPicker } from "@/components/googleSheetPicker";
import type { SpreadsheetWizardState } from "./types";

interface SourceStepProps {
  state: SpreadsheetWizardState;
  isGoogleConnected: boolean;
  isLoadingIntegrations: boolean;
  isLoading: boolean;
  onGoogleSelect: (id: string, name: string) => void;
  onExcelFile: (file: File) => void;
}

export function SourceStep({
  state,
  isGoogleConnected,
  isLoadingIntegrations,
  isLoading,
  onGoogleSelect,
  onExcelFile,
}: SourceStepProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sheetLink, setSheetLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const pastedSheetId = parseSpreadsheetId(sheetLink);

  const handlePicked = (id: string, name: string) => {
    if (pastedSheetId && pastedSheetId !== id) {
      setLinkError(
        "That is a different sheet from the link you pasted. Choose the linked sheet, or clear the link first.",
      );
      return;
    }
    setLinkError(null);
    onGoogleSelect(id, name);
  };

  return (
    <div className="space-y-5">
      {state.error && (
        <Alert variant="destructive">
          <AlertTitle>Could not read the spreadsheet</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <p className="text-sm text-muted-foreground">
        Pick the spreadsheet your team already uses. ConvoForm reads its columns
        and asks only the ones you choose.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-green-100">
              <FileSpreadsheet className="size-5 text-green-600" />
            </div>
            <CardTitle className="text-base">Google Sheet</CardTitle>
            <CardDescription>
              Append each finished conversation to a Google Sheet you own.
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto space-y-3">
            {isLoadingIntegrations ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Checking Google Sheets connection...
              </p>
            ) : isGoogleConnected ? (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="google-sheet-link" className="text-xs">
                    Paste a sheet link (optional)
                  </Label>
                  <Input
                    id="google-sheet-link"
                    value={sheetLink}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    onChange={(event) => {
                      setSheetLink(event.target.value);
                      setLinkError(null);
                    }}
                  />
                </div>
                <GoogleSheetPicker
                  label="Choose Google Sheet"
                  disabled={isLoading}
                  onSelect={handlePicked}
                />
                {linkError ? (
                  <p className="text-xs text-destructive">{linkError}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    A pasted link only pre-fills the sheet. You still confirm
                    the file in Google Picker so ConvoForm can read it.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-amber-700">
                  Connect Google Sheets first. ConvoForm uses the existing
                  Settings → Integrations connection.
                </p>
                <Button variant="outline" asChild className="w-full">
                  <Link
                    href="/settings/integrations"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Connect Google Sheets
                    <ArrowRight className="ml-2 size-4" />
                  </Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-blue-100">
              <FileUp className="size-5 text-blue-600" />
            </div>
            <CardTitle className="text-base">Upload Excel</CardTitle>
            <CardDescription>
              Start from an `.xlsx` file. You can download a filled copy later.
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) onExcelFile(file);
              }}
            />
            <Button
              variant="outline"
              className="w-full cursor-pointer"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
            >
              {isLoading ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Upload className="mr-2 size-4" />
              )}
              Upload `.xlsx`
            </Button>
            <p className="text-xs text-muted-foreground">
              Maximum 5 MB. `.xls`, `.xlsm` and `.csv` are not supported yet.
              Excel files are a copy, not a live sync.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function parseSpreadsheetId(link: string): string | null {
  const match = link.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return match?.[1] ?? null;
}
