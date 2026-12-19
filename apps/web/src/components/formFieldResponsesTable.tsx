"use client";

import { FileDisplay } from "@/components/fileDisplay";
import {
  RepeatableGroupCell,
  getConversationTableData,
  renderCellValue,
} from "@/components/queryComponents/table/utils";
import { cn } from "@/lib/utils";
import type { Conversation } from "@convoform/db/src/schema";

import { Table, TableBody, TableCell, TableRow } from "@convoform/ui";
import { CirclePlay, Image as ImageIcon } from "lucide-react";
type Props = {
  formFieldResponses: Conversation["formFieldResponses"];
};

/** A video answer is stored as a FileUpload id; empty means unanswered. */
export function hasVideoAnswer(value: string | null | undefined) {
  return Boolean(value?.trim());
}

/** A photo answer is stored as a FileUpload id; empty means unanswered. */
export function hasPhotoAnswer(value: string | null | undefined) {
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

          if (fieldConfig?.inputType === "photo") {
            const photoTriggerId = `photo-view-${index}-${columnName
              .replace(/\s+/g, "-")
              .toLowerCase()}`;

            return (
              <TableRow
                key={`${index}-${columnName}-${value}`}
                className="photo-response-row w-full"
              >
                <FormFieldResponsesTableCell className="text-subtle-foreground">
                  {hasPhotoAnswer(value) ? (
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById(photoTriggerId)?.click()
                      }
                      className="inline-flex items-center gap-1.5 rounded-sm text-left transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      aria-label={`View photo answer for ${columnName}`}
                    >
                      <ImageIcon
                        aria-hidden="true"
                        className="size-4 shrink-0"
                      />
                      {columnName}
                    </button>
                  ) : (
                    columnName
                  )}
                </FormFieldResponsesTableCell>
                <FormFieldResponsesTableCell className="font-medium">
                  {hasPhotoAnswer(value) ? (
                    <FileDisplay
                      fileId={value}
                      kind="photo"
                      display="thumbnail"
                      triggerId={photoTriggerId}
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

          if (fieldConfig?.inputType === "video") {
            const videoTriggerId = `video-play-${index}-${columnName
              .replace(/\s+/g, "-")
              .toLowerCase()}`;

            return (
              <TableRow
                key={`${index}-${columnName}-${value}`}
                className="video-response-row w-full"
              >
                <FormFieldResponsesTableCell className="text-subtle-foreground">
                  {hasVideoAnswer(value) ? (
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById(videoTriggerId)?.click()
                      }
                      className="inline-flex items-center gap-1.5 rounded-sm text-left transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      aria-label={`Play video answer for ${columnName}`}
                    >
                      <CirclePlay
                        aria-hidden="true"
                        className="size-4 shrink-0"
                      />
                      {columnName}
                    </button>
                  ) : (
                    columnName
                  )}
                </FormFieldResponsesTableCell>
                <FormFieldResponsesTableCell className="font-medium">
                  {hasVideoAnswer(value) ? (
                    <FileDisplay
                      fileId={value}
                      kind="video"
                      display="thumbnail"
                      triggerId={videoTriggerId}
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
