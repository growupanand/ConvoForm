import { FileDisplay } from "@/components/fileDisplay"; // Add import for file display
import { formatDate, formatDateTime } from "@/lib/utils";
import {
  type NumberInputConfigSchema,
  type RepeatableGroupInputConfigSchema,
  formatNumberWithAffixes,
  getPhotoAnswerPath,
  getRepeatableGroupResponseEntries,
  getVideoAnswerPath,
} from "@convoform/db/src/schema";
import type { RatingInputConfigSchema } from "@convoform/db/src/schema";
import type {
  Conversation,
  DatePickerInputConfigSchema,
  FormFieldResponses,
} from "@convoform/db/src/schema";
import { Calendar, ChevronRight, Clock, Star } from "lucide-react";

/**
 * Format conversation fields data for TableComponent,
 * Example: `<TableComponent tableData={tableData} />`
 * @param formFieldResponses
 * @returns
 */

export function getConversationTableData(
  formFieldResponses: Conversation["formFieldResponses"],
) {
  if (!formFieldResponses || !Array.isArray(formFieldResponses)) {
    return {};
  }

  return formFieldResponses.reduce(
    (acc, data) => {
      // Only check if fieldName exists, allow null fieldValues
      if (!data.fieldName) return acc;

      acc[data.fieldName] = {
        value: data.fieldValue || "", // Convert null to empty string
        config: data.fieldConfiguration || {},
      };

      return acc;
    },
    {} as Record<
      string,
      { value: string | null; config: FormFieldResponses["fieldConfiguration"] }
    >,
  );
}

/**
 * Format conversation fields data for Data Tables, flattening values to avoid rendering objects
 * @param formFieldResponses
 * @returns Record with flattened values instead of {value, config} objects
 */
export function getFlatConversationTableData(
  formFieldResponses: Conversation["formFieldResponses"],
): Record<string, string> {
  if (!formFieldResponses || !Array.isArray(formFieldResponses)) {
    return {};
  }

  return formFieldResponses.reduce(
    (acc, data) => {
      if (!data.fieldName) return acc;

      // Store only the value, not the whole object
      const value = data.fieldValue || "";
      const config = data.fieldConfiguration || {};

      // For date fields, format them properly
      if (config.inputType === "datePicker" && value) {
        const includeTime = config.inputConfiguration?.includeTime;
        acc[data.fieldName] = includeTime
          ? formatDateTime(value)
          : formatDate(value);
      } else if (
        (config.inputType === "video" || config.inputType === "photo") &&
        value
      ) {
        // A stable link, never the raw FileUpload id.
        const path =
          config.inputType === "photo"
            ? getPhotoAnswerPath(value)
            : getVideoAnswerPath(value);
        acc[data.fieldName] =
          typeof window !== "undefined"
            ? `${window.location.origin}${path}`
            : path;
      } else {
        acc[data.fieldName] = value;
      }

      return acc;
    },
    {} as Record<string, string>,
  );
}

export function renderCellValue(
  value: string,
  fieldConfig?: FormFieldResponses["fieldConfiguration"],
): React.ReactNode {
  // Handle null values
  if (value === null) return "";

  // Return early if no field configuration
  if (!fieldConfig) return value;

  // Handle date fields
  if (isDatePickerField(fieldConfig)) {
    const dateValue = new Date(value);
    if (isValidDateString(value, dateValue)) {
      const { inputConfiguration } = fieldConfig;
      const formattedDate = inputConfiguration?.includeTime
        ? formatDateTime(value)
        : formatDate(value);

      return (
        <div className="flex items-start gap-2 ">
          <span>
            {inputConfiguration?.includeTime ? (
              <Clock className="h-4 w-4 text-muted-foreground inline-block" />
            ) : (
              <Calendar className="h-4 w-4 text-muted-foreground inline-block" />
            )}
          </span>
          <span className="text-justify">{formattedDate}</span>
        </div>
      );
    }
  }

  // Handle rating fields
  if (isRatingField(fieldConfig)) {
    const ratingValue = Number.parseInt(value, 10);
    if (!Number.isNaN(ratingValue)) {
      const maxRating = fieldConfig.inputConfiguration?.maxRating || 5;

      return (
        <div className="flex items-center gap-1">
          {Array.from({ length: maxRating }, (_, i) => (
            <Star
              // biome-ignore lint/suspicious/noArrayIndexKey: <explanation>
              key={i}
              size={16}
              className={
                i < ratingValue
                  ? "fill-yellow-400 text-yellow-400"
                  : "text-gray-300"
              }
            />
          ))}
          <span className="ml-2 text-sm text-muted-foreground">
            ({ratingValue}/{maxRating})
          </span>
        </div>
      );
    }
  }

  // Handle file upload fields
  if (isFileUploadField(fieldConfig)) {
    // The value should be a file ID
    if (value && typeof value === "string") {
      return <FileDisplay fileId={value} kind="document" />;
    }
    return (
      <span className="text-muted-foreground italic">No file uploaded</span>
    );
  }

  // Video answers are also FileUpload ids; FileDisplay renders the player.
  if (isVideoField(fieldConfig)) {
    if (value && typeof value === "string") {
      return <FileDisplay fileId={value} kind="video" />;
    }
    return (
      <span className="text-muted-foreground italic">No video recorded</span>
    );
  }

  // Photo answers are FileUpload ids under the photos/ prefix.
  if (isPhotoField(fieldConfig)) {
    if (value && typeof value === "string") {
      return <FileDisplay fileId={value} kind="photo" />;
    }
    return <span className="text-muted-foreground italic">Not answered</span>;
  }

  // Number answers are stored as canonical plain numbers; prefix/suffix are
  // display-only.
  if (isNumberField(fieldConfig)) {
    if (!value) return "";
    return formatNumberWithAffixes(value, fieldConfig.inputConfiguration, {
      group: false,
    });
  }

  // Group answers are JSON strings. Only the response's snapshotted input type
  // decides whether to parse them; a text answer that looks like JSON stays
  // plain text.
  if (isRepeatableGroupField(fieldConfig)) {
    return (
      <RepeatableGroupCell
        value={value}
        inputConfiguration={fieldConfig.inputConfiguration}
        inputType={fieldConfig.inputType}
      />
    );
  }

  return value;
}

export function RepeatableGroupCell({
  value,
  inputConfiguration,
  inputType,
  label,
}: {
  value: string;
  inputConfiguration: RepeatableGroupInputConfigSchema;
  inputType: string;
  label?: string;
}) {
  const entries = getRepeatableGroupResponseEntries(value, { inputType }) ?? [];
  const configuredChildNames =
    inputConfiguration?.childFields?.map((childField) => childField.name) ?? [];
  // Older entries may contain child fields that were removed from the group
  // after they were submitted. Render their stored keys too.
  const childNames = [
    ...configuredChildNames,
    ...Array.from(
      new Set(
        entries.flatMap((entry) =>
          Object.keys(entry).filter(
            (key) => !configuredChildNames.includes(key),
          ),
        ),
      ),
    ),
  ];

  if (entries.length === 0) {
    return <span className="text-muted-foreground italic">No entries</span>;
  }

  return (
    <details className="group w-full min-w-0">
      <summary
        className={`cursor-pointer list-none rounded-md text-sm outline-hidden transition-colors hover:bg-emphasis/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden [&::marker]:hidden ${
          label
            ? "grid w-full grid-cols-2 items-center gap-4"
            : "inline-flex items-center gap-2"
        }`}
      >
        {label && (
          <span className="inline-flex items-center gap-2">
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
            <span className="font-medium text-muted-foreground transition-colors group-hover:text-foreground">
              {label}
            </span>
          </span>
        )}
        <span className="inline-flex items-center justify-self-start rounded-md bg-emphasis/60 px-2 py-1 font-medium text-foreground transition-colors group-hover:bg-emphasis">
          {entries.length} {entries.length === 1 ? "entry" : "entries"}
        </span>
      </summary>
      <div className="mt-2 space-y-2">
        {entries.map((entry, entryIndex) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: entries have no ids
            key={entryIndex}
            className="w-full min-w-0 rounded-md border bg-muted/40 p-2.5 text-sm"
          >
            {childNames.map((childName) => (
              <div key={childName} className="flex flex-wrap gap-x-2">
                <span className="break-words text-muted-foreground">
                  {childName}:
                </span>
                <span className="min-w-0 break-words font-medium text-foreground">
                  {entry[childName] || "-"}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </details>
  );
}

// Type guard to check if this is a date picker field
function isDatePickerField(
  config: FormFieldResponses["fieldConfiguration"],
): config is {
  inputType: "datePicker";
  inputConfiguration: DatePickerInputConfigSchema;
} {
  return config?.inputType === "datePicker";
}

// Helper function to validate date strings
function isValidDateString(value: string, dateValue: Date): boolean {
  return (
    !!value &&
    !Number.isNaN(dateValue.getTime()) &&
    typeof value === "string" &&
    value.includes("-")
  );
}

// Add this type guard after the isDatePickerField function
function isRatingField(
  config: FormFieldResponses["fieldConfiguration"],
): config is {
  inputType: "rating";
  inputConfiguration: RatingInputConfigSchema;
} {
  return config?.inputType === "rating";
}

// Type guard to check if this is a file upload field
function isFileUploadField(
  config: FormFieldResponses["fieldConfiguration"],
): config is {
  inputType: "fileUpload";
  inputConfiguration: any; // We can make this more specific later if needed
} {
  return config?.inputType === "fileUpload";
}

function isRepeatableGroupField(
  config: FormFieldResponses["fieldConfiguration"],
): config is {
  inputType: "repeatableGroup";
  inputConfiguration: RepeatableGroupInputConfigSchema;
} {
  return config?.inputType === "repeatableGroup";
}

function isNumberField(
  config: FormFieldResponses["fieldConfiguration"],
): config is {
  inputType: "number";
  inputConfiguration: NumberInputConfigSchema;
} {
  return config?.inputType === "number";
}

function isVideoField(
  config: FormFieldResponses["fieldConfiguration"],
): config is {
  inputType: "video";
  inputConfiguration: any; // Video config is not needed to render the cell
} {
  return config?.inputType === "video";
}

function isPhotoField(
  config: FormFieldResponses["fieldConfiguration"],
): config is {
  inputType: "photo";
  inputConfiguration: any; // Photo config is not needed to render the cell
} {
  return config?.inputType === "photo";
}
