import { Skeleton, Table, TableBody, TableCell, TableRow } from "@convoform/ui";

/**
 * Loading placeholder for the collected-information table.
 *
 * Kept as its own server component: the real table is a client component, and
 * reading a static `.Skeleton` property off that client reference is undefined
 * during server rendering (React error #130 when switching responses).
 */
export function FormFieldResponsesTableSkeleton({
  rowsCount = 3,
}: {
  rowsCount?: number;
}) {
  return (
    <Table>
      <TableBody>
        {Array.from({ length: rowsCount }).map((_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static loading rows
          <TableRow key={index}>
            <TableCell className="py-2 align-text-top whitespace-pre-line text-justify break-words font-normal">
              <Skeleton className="h-4 w-full bg-gray-200" />
            </TableCell>
            <TableCell className="py-2 align-text-top whitespace-pre-line text-justify break-words font-normal">
              <Skeleton className="h-4 w-full" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
