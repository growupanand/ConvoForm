import {
  getConversationTableData,
  getFlatConversationTableData,
} from "@/components/queryComponents/table/utils";
import { isConversationInProgress } from "@/lib/conversationStatus";
import type { Conversation, FormLabelCategory } from "@convoform/db/src/schema";
import { getLanguageInfo } from "@convoform/db/src/schema";
import { getVisibleConversationLabels } from "@convoform/db/src/schema/conversations/conversationLabels";
import { useEffect, useMemo, useState } from "react";

export type CsvHeader = {
  label: string;
  key: string;
};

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

/**
 * Form field names are user-controlled and often collide with the table's
 * built-in columns ("name", "status", ...). Namespacing keeps them separate
 * while the header still shows the original field name.
 */
const FORM_FIELD_COLUMN_PREFIX = "field:";

function getFormFieldColumnKey(fieldName: string) {
  return `${FORM_FIELD_COLUMN_PREFIX}${fieldName}`;
}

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
  } = useMemo(() => {
    let formFieldResponsesColumns = [] as string[];
    const trackingParamColumns = new Set(trackingParamNames);
    const tableData = [];
    const csvData = [];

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
      csvData.push({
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
        ...namespacedCsvFields,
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

    const csvHeaders: CsvHeader[] = [
      ...BASE_CSV_HEADERS,
      ...uniqueFormFieldResponsesColumns.map((column) => ({
        label: column.label,
        key: column.key,
      })),
      ...uniqueTrackingParamColumns.map((column) => ({
        label: column.label,
        key: column.key,
      })),
      ...categories.map((category) => ({
        label: `Tag: ${category.name}`,
        key: getTagColumnKey(category.id),
      })),
    ];

    return {
      tableData,
      uniqueFormFieldResponsesColumns,
      uniqueTrackingParamColumns,
      csvData,
      csvHeaders,
    };
  }, [data, categories, trackingParamNames]);

  return {
    tableData,
    uniqueFormFieldResponsesColumns,
    uniqueTrackingParamColumns,
    csvData,
    csvHeaders,
    perPage,
    setPerPage,
    pageIndex,
    setPageIndex,
  };
}
