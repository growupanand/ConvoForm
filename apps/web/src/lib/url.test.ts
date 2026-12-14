import { afterEach, describe, expect, it, mock } from "bun:test";

import { appendQueryParams, copyLinkToClipboard } from "./url";

const originalNavigator = globalThis.navigator;

function setClipboard(writeText: (value: string) => Promise<void>) {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { clipboard: { writeText } },
  });
}

afterEach(() => {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: originalNavigator,
  });
});

describe("copyLinkToClipboard", () => {
  it("returns true when the clipboard write succeeds", async () => {
    const writeText = mock(() => Promise.resolve());
    setClipboard(writeText);

    await expect(copyLinkToClipboard("https://example.com")).resolves.toBe(
      true,
    );
    expect(writeText).toHaveBeenCalledWith("https://example.com");
  });

  it("returns false when the clipboard is unavailable or denied", async () => {
    setClipboard(() => Promise.reject(new Error("denied")));

    await expect(copyLinkToClipboard("https://example.com")).resolves.toBe(
      false,
    );

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {},
    });

    await expect(copyLinkToClipboard("https://example.com")).resolves.toBe(
      false,
    );
  });
});

describe("appendQueryParams", () => {
  it("appends params and preserves an existing query", () => {
    expect(
      appendQueryParams(
        "https://example.com/view/form_1",
        new URLSearchParams({ advisor_code: "AD 001" }),
      ),
    ).toBe("https://example.com/view/form_1?advisor_code=AD+001");
    expect(
      appendQueryParams(
        "https://example.com/view/form_1?source=email",
        new URLSearchParams({ advisor_code: "AD-001" }),
      ),
    ).toBe("https://example.com/view/form_1?source=email&advisor_code=AD-001");
  });

  it("returns the url unchanged when there are no params", () => {
    expect(
      appendQueryParams(
        "https://example.com/view/form_1",
        new URLSearchParams(),
      ),
    ).toBe("https://example.com/view/form_1");
  });
});
