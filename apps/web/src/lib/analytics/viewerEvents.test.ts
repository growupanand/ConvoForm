import { describe, expect, it } from "bun:test";
import { MediaStorageError } from "@/components/formViewer/DynamicAnswerInput/mediaUpload";
import { TRPCClientError } from "@trpc/client";
import type { CaptureResult } from "posthog-js";
import { getBrowserUploadErrorType } from "./browserUploadError";
import { removeHiddenFieldValues } from "./viewerEvents";

const PHONE = "919876543210";
const formUrl = `https://www.convoform.com/view/form_1?phone=${PHONE}&utm_source=secret-lead`;

function createEvent(event: string): CaptureResult {
  return {
    uuid: "uuid",
    event,
    properties: {
      formId: "form_1",
      hiddenFieldNames: ["phone", "utm_source"],
      $current_url: formUrl,
      $session_entry_url: formUrl,
      $referrer: `${formUrl}#top`,
      $host: "www.convoform.com",
      utm_source: "secret-lead",
      $session_entry_utm_source: "secret-lead",
      utm_medium: "email",
    },
    $set_once: {
      $initial_current_url: formUrl,
      $initial_utm_source: "secret-lead",
    },
  } as unknown as CaptureResult;
}

describe("removeHiddenFieldValues", () => {
  it("removes hidden field values from viewer events but keeps their names", () => {
    const result = removeHiddenFieldValues(createEvent("landingScreen:view"));

    expect(JSON.stringify(result)).not.toContain(PHONE);
    expect(JSON.stringify(result)).not.toContain("secret-lead");
    expect(result?.properties).toMatchObject({
      hiddenFieldNames: ["phone", "utm_source"],
      $current_url: "https://www.convoform.com/view/form_1",
      utm_medium: "email",
      // Needed by the project's localhost test account filter.
      $host: "www.convoform.com",
    });
  });

  it("leaves all other events unchanged", () => {
    const event = createEvent("$pageview");
    expect(removeHiddenFieldValues(event)).toBe(event);
    expect(removeHiddenFieldValues(null)).toBeNull();
  });
});

describe("getBrowserUploadErrorType", () => {
  const trpcError = (data: unknown) =>
    new TRPCClientError("failed", {
      result: { error: { code: -32603, message: "failed", data } },
    } as never);

  it("reports failures the server cannot see", () => {
    expect(
      getBrowserUploadErrorType(
        new MediaStorageError("tooLargeForStorage", ""),
      ),
    ).toBe("too_large_for_storage");
    expect(
      getBrowserUploadErrorType(new TRPCClientError("Failed to fetch")),
    ).toBe("request_failed");
    expect(getBrowserUploadErrorType(trpcError({ zodError: {} }))).toBe(
      "invalid_input",
    );
  });

  it("ignores errors the server already tracked", () => {
    expect(getBrowserUploadErrorType(trpcError({ zodError: null }))).toBeNull();
    expect(getBrowserUploadErrorType(new Error("cancelled"))).toBeNull();
  });
});
