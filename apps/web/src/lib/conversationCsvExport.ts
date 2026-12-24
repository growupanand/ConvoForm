import {
  type FormFieldResponses,
  getRepeatableGroupResponseEntries,
} from "@convoform/db/src/schema";

/**
 * Form field names are user-controlled and often collide with the table's
 * built-in columns ("name", "status", ...). Namespacing keeps them separate
 * while the header still shows the original field name.
 */
const FORM_FIELD_COLUMN_PREFIX = "field:";

/** Prefix expanded group columns so they cannot collide with regular fields. */
const GROUP_ENTRY_COLUMN_PREFIX = "group-entry:";

export type CsvHeader = {
  label: string;
  key: string;
};

export type ExpandedFormFieldLayout =
  | {
      type: "regular";
      fieldName: string;
    }
  | {
      type: "group";
      fieldName: string;
      childNames: string[];
      entryCount: number;
    };

export type ExpandedCsvLayout = {
  fields: ExpandedFormFieldLayout[];
  columns: CsvHeader[];
  hasRepeatableGroups: boolean;
};

type RepeatableGroupConfig = {
  inputType: "repeatableGroup";
  inputConfiguration: {
    childFields?: Array<{ name: string }>;
  };
};

function isRepeatableGroupConfig(
  config: FormFieldResponses["fieldConfiguration"] | null | undefined,
): config is FormFieldResponses["fieldConfiguration"] & RepeatableGroupConfig {
  return config?.inputType === "repeatableGroup";
}

export function getFormFieldColumnKey(fieldName: string) {
  return `${FORM_FIELD_COLUMN_PREFIX}${fieldName}`;
}

function getGroupEntryColumnKey(
  fieldName: string,
  entryIndex: number,
  childName: string,
) {
  return `${GROUP_ENTRY_COLUMN_PREFIX}${encodeURIComponent(fieldName)}|${entryIndex}|${encodeURIComponent(childName)}`;
}

function getGroupEntryColumnLabel(
  fieldName: string,
  entryNumber: number,
  childName: string,
) {
  return `${fieldName} ${entryNumber} - ${childName}`;
}

function getChildNamesForResponse(response: FormFieldResponses) {
  const entries =
    getRepeatableGroupResponseEntries(
      response.fieldValue,
      response.fieldConfiguration,
    ) ?? [];

  if (!isRepeatableGroupConfig(response.fieldConfiguration)) {
    return { childNames: [], entries };
  }

  const childNames: string[] = [];
  const seen = new Set<string>();
  const addChildName = (name: string) => {
    if (!name || seen.has(name)) return;
    seen.add(name);
    childNames.push(name);
  };

  for (const childField of response.fieldConfiguration.inputConfiguration
    ?.childFields ?? []) {
    addChildName(childField.name);
  }

  // Older entries may contain child fields that were removed from the group
  // after they were submitted. Keep their stored keys as columns too.
  for (const entry of entries) {
    for (const key of Object.keys(entry)) {
      addChildName(key);
    }
  }

  return { childNames, entries };
}

/**
 * Builds the column layout for the expanded repeatable group CSV export.
 * Each group child field gets its own column for every entry index that
 * appears in the exported conversations (at least one).
 */
export function buildExpandedCsvLayout(
  conversations: Array<FormFieldResponses[] | null | undefined>,
): ExpandedCsvLayout {
  const fieldOrder: string[] = [];
  const seenFields = new Set<string>();
  const regularFields = new Set<string>();
  const groupFields = new Map<
    string,
    { childNames: string[]; entryCount: number }
  >();

  for (const formFieldResponses of conversations) {
    if (!Array.isArray(formFieldResponses)) continue;

    for (const response of formFieldResponses) {
      if (!response.fieldName) continue;

      if (!seenFields.has(response.fieldName)) {
        seenFields.add(response.fieldName);
        fieldOrder.push(response.fieldName);
      }

      if (!isRepeatableGroupConfig(response.fieldConfiguration)) {
        regularFields.add(response.fieldName);
        continue;
      }

      const { childNames, entries } = getChildNamesForResponse(response);
      const existing = groupFields.get(response.fieldName) ?? {
        childNames: [],
        entryCount: 0,
      };

      for (const childName of childNames) {
        if (!existing.childNames.includes(childName)) {
          existing.childNames.push(childName);
        }
      }
      existing.entryCount = Math.max(existing.entryCount, entries.length);
      groupFields.set(response.fieldName, existing);
    }
  }

  const fields: ExpandedFormFieldLayout[] = [];
  const columns: CsvHeader[] = [];

  for (const fieldName of fieldOrder) {
    const group = groupFields.get(fieldName);

    if (group) {
      // A group field always gets columns, even when every response is empty.
      const entryCount = Math.max(1, group.entryCount);
      fields.push({
        type: "group",
        fieldName,
        childNames: group.childNames,
        entryCount,
      });

      for (let entryIndex = 0; entryIndex < entryCount; entryIndex += 1) {
        for (const childName of group.childNames) {
          columns.push({
            key: getGroupEntryColumnKey(fieldName, entryIndex, childName),
            label: getGroupEntryColumnLabel(
              fieldName,
              entryIndex + 1,
              childName,
            ),
          });
        }
      }
      continue;
    }

    if (regularFields.has(fieldName)) {
      fields.push({ type: "regular", fieldName });
      columns.push({
        key: getFormFieldColumnKey(fieldName),
        label: fieldName,
      });
    }
  }

  return {
    fields,
    columns,
    hasRepeatableGroups: groupFields.size > 0,
  };
}

/**
 * Builds one expanded CSV row. Regular fields reuse the flattened export
 * values; repeatable groups are split into one cell per child field per entry.
 */
export function buildExpandedCsvRowValues(
  formFieldResponses: FormFieldResponses[] | null | undefined,
  layout: ExpandedCsvLayout,
  flattenedFormFieldValues: Record<string, string>,
): Record<string, string> {
  const groupResponses = new Map<string, FormFieldResponses>();

  if (Array.isArray(formFieldResponses)) {
    for (const response of formFieldResponses) {
      if (
        response.fieldName &&
        isRepeatableGroupConfig(response.fieldConfiguration)
      ) {
        groupResponses.set(response.fieldName, response);
      }
    }
  }

  const rowValues: Record<string, string> = {};

  for (const field of layout.fields) {
    if (field.type === "regular") {
      rowValues[getFormFieldColumnKey(field.fieldName)] =
        flattenedFormFieldValues[field.fieldName] ?? "";
      continue;
    }

    const response = groupResponses.get(field.fieldName);
    const entries = response
      ? getRepeatableGroupResponseEntries(
          response.fieldValue,
          response.fieldConfiguration,
        ) ?? []
      : [];

    for (let entryIndex = 0; entryIndex < field.entryCount; entryIndex += 1) {
      const entry = entries[entryIndex];
      for (const childName of field.childNames) {
        rowValues[
          getGroupEntryColumnKey(field.fieldName, entryIndex, childName)
        ] = entry?.[childName] ?? "";
      }
    }
  }

  return rowValues;
}
