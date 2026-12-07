import { afterEach, describe, expect, it } from "bun:test";

import { MAX_TRACKING_PARAM_VALUE_LENGTH } from "@convoform/db/src/schema";
import { readTrackingParamsFromLocation } from "./trackingParams";

const originalWindow = globalThis.window;

function setLocationSearch(search: string) {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { search } },
  });
}

afterEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow,
  });
});

describe("readTrackingParamsFromLocation", () => {
  it("captures only declared URL parameters", () => {
    setLocationSearch("?advisor_code=RAVI01&bogus=1");

    expect(readTrackingParamsFromLocation(["advisor_code"])).toEqual({
      advisor_code: "RAVI01",
    });
  });

  it("skips empty values and caps long values", () => {
    setLocationSearch(
      `?advisor_code=&source=${"x".repeat(MAX_TRACKING_PARAM_VALUE_LENGTH + 20)}`,
    );

    expect(readTrackingParamsFromLocation(["advisor_code", "source"])).toEqual({
      source: "x".repeat(MAX_TRACKING_PARAM_VALUE_LENGTH),
    });
  });

  it("returns nothing when the form declares no hidden fields", () => {
    setLocationSearch("?advisor_code=RAVI01");

    expect(readTrackingParamsFromLocation([])).toEqual({});
    expect(readTrackingParamsFromLocation(undefined)).toEqual({});
  });
});
