"use client";

import { api } from "@/trpc/react";
import type { Conversation } from "@convoform/db/src/schema";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@convoform/ui";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";
import { TableToolbar } from "./TableToolbar";
import { useConversationColumns } from "./columns";
import { useTableActions } from "./useTableActions";

const EMPTY_HIDDEN_FIELDS: string[] = [];

export function ConversationsDataTable(props: {
  data: Conversation[];
  formId: string;
}) {
  const { formId, data } = props;
  const { data: form } = api.form.getOne.useQuery({ id: formId });
  const recordExport = api.conversation.recordExport.useMutation();
  const categories = useMemo(
    () =>
      form?.labelSettings?.categoriesEnabled
        ? form.labelSettings.categories
        : [],
    [form?.labelSettings],
  );

  const {
    tableData,
    uniqueFormFieldResponsesColumns,
    uniqueTrackingParamColumns,
    csvData,
    csvHeaders,
    expandedCsvData,
    expandedCsvHeaders,
    hasRepeatableGroups,
    perPage,
    setPerPage,
    pageIndex,
    setPageIndex,
  } = useTableActions(
    data,
    categories,
    form?.hiddenFields ?? EMPTY_HIDDEN_FIELDS,
  );

  const columnDefs = useConversationColumns(
    formId,
    uniqueFormFieldResponsesColumns,
    uniqueTrackingParamColumns,
  );

  const table = useReactTable({
    data: tableData,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    state: {
      pagination: {
        pageIndex: pageIndex,
        pageSize: Number(perPage),
      },
    },
  });

  const exportFileName = `Responses ${new Date().toLocaleString()}.csv`;

  return (
    <>
      <TableToolbar
        table={table}
        perPage={perPage}
        setPerPage={setPerPage}
        setPageIndex={setPageIndex}
        onExport={() => recordExport.mutate({ formId })}
        csvData={csvData}
        csvHeaders={csvHeaders}
        expandedCsvData={expandedCsvData}
        expandedCsvHeaders={expandedCsvHeaders}
        hasRepeatableGroups={hasRepeatableGroups}
        exportFileName={exportFileName}
      />
      <div className="mt-3 rounded-lg border grow overflow-y-auto">
        <Table>
          <TableHeader className="sticky top-0 bg-background ">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id} className="align-top">
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody className=" bg-white">
            {table.getRowModel().rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="h-24 text-center text-muted-foreground"
                >
                  No responses match these filters.
                </TableCell>
              </TableRow>
            )}
            {table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() ? "selected" : ""}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className="align-top">
                    {cell.getValue() === ""
                      ? "empty string"
                      : flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
