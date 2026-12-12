import { FileDisplay } from "@/components/fileDisplay";
import {
  RepeatableGroupCell,
  getConversationTableData,
  renderCellValue,
} from "@/components/queryComponents/table/utils";
import { cn } from "@/lib/utils";
import type { Conversation } from "@convoform/db/src/schema";

import { Skeleton } from "@convoform/ui";
import { Table, TableBody, TableCell, TableRow } from "@convoform/ui";
import { Play } from "lucide-react";
type Props = {
  formFieldResponses: Conversation["formFieldResponses"];
};

/** A video answer is stored as a FileUpload id; empty means unanswered. */
export function hasVideoAnswer(value: string | null | undefined) {
  return Boolean(value?.trim());
}

export function FormFieldResponsesTable({
  formFieldResponses,
}: Readonly<Props>) {
  const tableData = getConversationTableData(formFieldResponses);
  const tableColumns = Object.keys(tableData);

  return (
    <Table className="text-base">
      <TableBody>
        {tableColumns.map((columnName, index) => {
          const value = tableData[columnName]?.value ?? "";
          const fieldConfig = tableData[columnName]?.config;

          if (fieldConfig?.inputType === "video") {
            return (
              <TableRow
                key={`${index}-${columnName}-${value}`}
                className="video-response-row w-full"
              >
                <FormFieldResponsesTableCell className="text-subtle-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    {hasVideoAnswer(value) && (
                      <Play
                        aria-hidden="true"
                        className="size-3.5 fill-current"
                      />
                    )}
                    {columnName}
                  </span>
                </FormFieldResponsesTableCell>
                <FormFieldResponsesTableCell className="font-medium">
                  {hasVideoAnswer(value) ? (
                    <FileDisplay
                      fileId={value}
                      kind="video"
                      display="thumbnail"
                    />
                  ) : (
                    <span className="text-muted-foreground italic">
                      Not answered
                    </span>
                  )}
                </FormFieldResponsesTableCell>
              </TableRow>
            );
          }

          if (fieldConfig?.inputType === "repeatableGroup") {
            return (
              <TableRow
                key={`${index}-${columnName}-${value}`}
                className="grid w-full grid-cols-1"
              >
                <FormFieldResponsesTableCell className="font-medium">
                  <RepeatableGroupCell
                    value={value}
                    inputConfiguration={fieldConfig.inputConfiguration}
                    inputType={fieldConfig.inputType}
                    label={columnName}
                  />
                </FormFieldResponsesTableCell>
              </TableRow>
            );
          }

          return (
            <TableRow
              key={`${index}-${columnName}-${value}`}
              className="grid grid-cols-2 gap-4 w-full"
            >
              <FormFieldResponsesTableCell className="text-subtle-foreground">
                {columnName}
              </FormFieldResponsesTableCell>
              <FormFieldResponsesTableCell className="font-medium">
                {renderCellValue(value, fieldConfig)}
              </FormFieldResponsesTableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

FormFieldResponsesTable.Skeleton = ({
  rowsCount = 3,
}: { rowsCount?: number }) => {
  return (
    <Table className="">
      <TableBody>
        {Array.from({ length: rowsCount }).map((_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: <explanation>
          <TableRow key={index}>
            <FormFieldResponsesTableCell>
              <Skeleton className="h-4 w-full bg-gray-200" />
            </FormFieldResponsesTableCell>
            <FormFieldResponsesTableCell>
              <Skeleton className="h-4 w-full" />
            </FormFieldResponsesTableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

function FormFieldResponsesTableCell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: HTMLTableCellElement["className"];
}) {
  return (
    <TableCell
      className={cn(
        "py-2 align-text-top whitespace-pre-line text-justify break-words font-normal",
        className,
      )}
    >
      {children}
    </TableCell>
  );
}
