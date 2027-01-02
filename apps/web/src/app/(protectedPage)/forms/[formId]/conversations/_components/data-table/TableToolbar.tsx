import { downloadCsv } from "@/lib/csv";
import { Button } from "@convoform/ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@convoform/ui";
import type { Table } from "@tanstack/react-table";
import { ChevronDown, ChevronLeft, ChevronRight, Download } from "lucide-react";

type CsvHeader = {
  label: string;
  key: string;
};

interface TableToolbarProps<TData> {
  table: Table<TData>;
  perPage: string;
  setPerPage: (value: string) => void;
  setPageIndex: (index: number) => void;
  csvData: Array<Record<string, unknown>>;
  csvHeaders: CsvHeader[];
  expandedCsvData: Array<Record<string, unknown>>;
  expandedCsvHeaders: CsvHeader[];
  hasRepeatableGroups: boolean;
  exportFileName: string;
  /** Called after each CSV download. */
  onExport: () => void;
}

export function TableToolbar<TData>({
  table,
  perPage,
  setPerPage,
  setPageIndex,
  csvData,
  csvHeaders,
  expandedCsvData,
  expandedCsvHeaders,
  hasRepeatableGroups,
  exportFileName,
  onExport,
}: TableToolbarProps<TData>) {
  const expandedExportFileName = exportFileName.replace(
    /\.csv$/i,
    " - expanded groups.csv",
  );
  const exportCsv = (file: Parameters<typeof downloadCsv>[0]) => {
    downloadCsv(file);
    onExport();
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={perPage} onValueChange={setPerPage}>
          <SelectTrigger
            className="h-9 w-[136px] bg-background"
            aria-label="Rows per page"
          >
            <SelectValue placeholder="Rows per page" />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="10">10 per page</SelectItem>
            <SelectItem value="20">20 per page</SelectItem>
            <SelectItem value="50">50 per page</SelectItem>
            <SelectItem value="100">100 per page</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex h-9 items-center rounded-md border border-input bg-background">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 rounded-md px-0 text-muted-foreground hover:text-foreground"
            aria-label="Previous page"
            onClick={() =>
              setPageIndex(table.getState().pagination.pageIndex - 1)
            }
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-[82px] px-1 text-center text-nowrap text-muted-foreground">
            Page{" "}
            <span className="font-semibold text-foreground">
              {table.getState().pagination.pageIndex + 1}
            </span>{" "}
            of {table.getPageCount()}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 rounded-md px-0 text-muted-foreground hover:text-foreground"
            aria-label="Next page"
            onClick={() =>
              setPageIndex(table.getState().pagination.pageIndex + 1)
            }
            disabled={!table.getCanNextPage()}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-center">
        <Button
          size="sm"
          variant="ghost"
          className="h-9 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground"
          onClick={() =>
            exportCsv({
              filename: exportFileName,
              headers: csvHeaders,
              rows: csvData,
            })
          }
        >
          <Download className="size-4" />
          <span>Export CSV</span>
        </Button>
        {hasRepeatableGroups && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                className="h-9 w-7 px-0 text-muted-foreground hover:text-foreground"
                aria-label="More CSV export options"
              >
                <ChevronDown className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuItem
                className="cursor-pointer"
                onSelect={() =>
                  exportCsv({
                    filename: expandedExportFileName,
                    headers: expandedCsvHeaders,
                    rows: expandedCsvData,
                  })
                }
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium">
                    Export CSV with expanded groups
                  </span>
                  <span className="text-xs text-muted-foreground">
                    One column per group child field and entry
                  </span>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
