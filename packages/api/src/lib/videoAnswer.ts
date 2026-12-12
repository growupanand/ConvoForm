import { formatVideoAnswerForExport } from "@convoform/db/src/schema/formFields/video";
import { getBaseUrl } from "../utils/url";

/**
 * Server-side export formatter. Video answers are stored as a `FileUpload.id`;
 * every export boundary must convert them to the stable authenticated link
 * instead of leaking the id.
 */
export function formatFieldValueForExport(
  fieldValue: string | null | undefined,
  inputType: string | undefined,
) {
  return formatVideoAnswerForExport(fieldValue, inputType, getBaseUrl());
}
