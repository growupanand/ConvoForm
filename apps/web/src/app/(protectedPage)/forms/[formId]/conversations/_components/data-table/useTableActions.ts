import {
  getConversationTableData,
  getFlatConversationTableData,
} from "@/components/queryComponents/table/utils";
import {
  type CsvHeader,
  buildExpandedCsvLayout,
  buildExpandedCsvRowValues,
  getFormFieldColumnKey,
} from "@/lib/conversationCsvExport";
import { isConversationInProgress } from "@/lib/conversationStatus";
import type { Conversation, FormLabelCategory } from "@convoform/db/src/schema";
import { getLanguageInfo } from "@convoform/db/src/schema";
import { getVisibleConversationLabels } from "@convoform/db/src/schema/conversations/conversationLabels";
import { useEffect, useMemo, useState } from "react";

export type { CsvHeader };

const BASE_CSV_HEADERS: CsvHeader[] = [
  { label: "id", key: "id" },
  { label: "name", key: "name" },
  { label: "createdAt", key: "createdAt" },
  { label: "channelType", key: "channelType" },
  { label: "language", key: "language" },
  { label: "status", key: "status" },
  { label: "Tone", key: "Tone" },
  { label: "Sentiment", key: "Sentiment" },
  { label: "Lead Temperature", key: "Lead Temperature" },
];

/** Prefix tag columns so ids cannot collide with a form field name. */
function getTagColumnKey(categoryId: string) {
  return `tag:${categoryId}`;
}

/** Prefix tracking columns so names cannot collide with a form field name. */
const TRACKING_PARAM_COLUMN_PREFIX = "tracking:";

function getTrackingParamColumnKey(name: string) {
  return `${TRACKING_PARAM_COLUMN_PREFIX}${name}`;
}

export function useTableActions(
  data: Conversation[],
  categories: FormLabelCategory[] = [],
  trackingParamNames: string[] = [],
) {
  const [perPage, setPerPage] = useState("10");
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    setPageIndex(0);
  }, [perPage]);

  const {
    tableData,
    uniqueFormFieldResponsesColumns,
    uniqueTrackingParamColumns,
    csvData,
    csvHeaders,
    expandedCsvData,
    expandedCsvHeaders,
    hasRepeatableGroups,
  } = useMemo(() => {
    let formFieldResponsesColumns = [] as string[];
    const trackingParamColumns = new Set(trackingParamNames);
    const tableData = [];
    const csvData = [];
    const expandedCsvData = [];
    const expandedLayout = buildExpandedCsvLayout(
      data.map((conversation) => conversation.formFieldResponses),
    );

    for (const conversation of data) {
      const {
        formFieldResponses,
        id,
        name,
        createdAt,
        finishedAt,
        channelType,
        metaData,
      } = conversation;
      const sanitizedFormFieldResponses =
        getConversationTableData(formFieldResponses);
      const flattenedFormFieldResponses =
        getFlatConversationTableData(formFieldResponses);
      const expandedFormFieldResponses = buildExpandedCsvRowValues(
        formFieldResponses,
        expandedLayout,
        flattenedFormFieldResponses,
      );
      const formFieldEntries = Object.entries(sanitizedFormFieldResponses);
      formFieldResponsesColumns = formFieldResponsesColumns.concat(
        formFieldEntries.map(([fieldName]) => fieldName),
      );

      const namespacedTableFields = Object.fromEntries(
        formFieldEntries.map(([fieldName, data]) => [
          getFormFieldColumnKey(fieldName),
          data,
        ]),
      );
      const namespacedCsvFields = Object.fromEntries(
        Object.entries(flattenedFormFieldResponses).map(
          ([fieldName, value]) => [getFormFieldColumnKey(fieldName), value],
        ),
      );

      const trackingParams = metaData?.trackingParams ?? {};
      const trackingEntries = Object.entries(trackingParams);
      for (const [trackingName] of trackingEntries) {
        trackingParamColumns.add(trackingName);
      }
      const namespacedTableTrackingFields = Object.fromEntries(
        trackingEntries.map(([trackingName, value]) => [
          getTrackingParamColumnKey(trackingName),
          value,
        ]),
      );

      const status = finishedAt
        ? "Finished"
        : isConversationInProgress(conversation)
          ? "In Progress"
          : "Abandoned";
      const labels = getVisibleConversationLabels(metaData);
      const languageCode = metaData?.language;
      const languageDisplay = languageCode
        ? getLanguageInfo(languageCode)?.nativeName ?? languageCode
        : "";

      // Data for table display (with nested objects for proper rendering)
      tableData.push({
        id,
        name,
        createdAt,
        channelType: channelType ?? "web",
        language: languageDisplay,
        status,
        labels,
        ...namespacedTableFields,
        ...namespacedTableTrackingFields,
      });

      // Data for CSV export (with flattened values). Tag columns are keyed by
      // category id so renaming a tag only changes the display header.
      const baseCsvRow = {
        id,
        name,
        createdAt: createdAt.toLocaleString(),
        channelType: channelType ?? "web",
        language: languageCode ?? "",
        status,
        Tone: labels.tone?.value ?? "",
        Sentiment: labels.sentiment?.value ?? "",
        "Lead Temperature": labels.temperature?.value ?? "",
        ...Object.fromEntries(
          categories.map((category) => [
            getTagColumnKey(category.id),
            labels.categories.find((label) => label.categoryId === category.id)
              ?.value ?? "",
          ]),
        ),
      };

      csvData.push({
        ...baseCsvRow,
        ...namespacedCsvFields,
        ...namespacedTableTrackingFields,
      });

      // Expanded CSV export splits every repeatable group field into one
      // column per child field and entry instead of exporting raw JSON.
      expandedCsvData.push({
        ...baseCsvRow,
        ...expandedFormFieldResponses,
        ...namespacedTableTrackingFields,
      });
    }

    const uniqueFormFieldResponsesColumns = Array.from(
      new Set(formFieldResponsesColumns),
    ).map((fieldName) => ({
      key: getFormFieldColumnKey(fieldName),
      label: fieldName,
    }));

    const uniqueTrackingParamColumns = Array.from(trackingParamColumns).map(
      (trackingName) => ({
        key: getTrackingParamColumnKey(trackingName),
        label: trackingName,
      }),
    );

    const trailingCsvHeaders: CsvHeader[] = [
      ...uniqueTrackingParamColumns.map((column) => ({
        label: column.label,
        key: column.key,
      })),
      ...categories.map((category) => ({
        label: `Tag: ${category.name}`,
        key: getTagColumnKey(category.id),
      })),
    ];

    const csvHeaders: CsvHeader[] = [
      ...BASE_CSV_HEADERS,
      ...uniqueFormFieldResponsesColumns.map((column) => ({
        label: column.label,
        key: column.key,
      })),
      ...trailingCsvHeaders,
    ];

    const expandedCsvHeaders: CsvHeader[] = [
      ...BASE_CSV_HEADERS,
      ...expandedLayout.columns,
      ...trailingCsvHeaders,
    ];

    return {
      tableData,
      uniqueFormFieldResponsesColumns,
      uniqueTrackingParamColumns,
      csvData,
      csvHeaders,
      expandedCsvData,
      expandedCsvHeaders,
      hasRepeatableGroups: expandedLayout.hasRepeatableGroups,
    };
  }, [data, categories, trackingParamNames]);

  return {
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
  };
}
