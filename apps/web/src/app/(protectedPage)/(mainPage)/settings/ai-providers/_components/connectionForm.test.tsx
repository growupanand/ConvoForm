import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import type {
  ConnectionTestState,
  ConnectionValues,
} from "./aiProviders.utils";
import { ConnectionFormView } from "./connectionForm";

const values: ConnectionValues = {
  provider: "openai",
  label: "Main key",
  secret: "fake-key-123456",
  accountId: "",
  baseUrl: "",
  model: "",
};

function render(
  test: ConnectionTestState,
  overrides: Partial<React.ComponentProps<typeof ConnectionFormView>> = {},
) {
  const noop = () => undefined;
  const html = renderToStaticMarkup(
    <ConnectionFormView
      values={values}
      test={test}
      isReplacing={false}
      isSaving={false}
      onChange={noop}
      onTest={noop}
      onSave={noop}
      onCancel={noop}
      {...overrides}
    />,
  );
  const isDisabled = (label: string) => {
    const button = html.match(
      new RegExp(`<button[^>]*>${label}</button>`),
    )?.[0];
    if (!button) throw new Error(`No ${label} button`);
    return button.includes('disabled=""');
  };

  return { html, isDisabled };
}

describe("ConnectionFormView", () => {
  it("asks for a test before saving", () => {
    const { html, isDisabled } = render({ status: "untested" });

    expect(html).toContain("Test the connection first");
    expect(isDisabled("Test connection")).toBe(false);
    expect(isDisabled("Save")).toBe(true);
  });

  it("blocks both actions while testing", () => {
    const { html, isDisabled } = render({ status: "testing" });

    expect(html).toContain("Testing with a small real request");
    expect(isDisabled("Test connection")).toBe(true);
    expect(isDisabled("Save")).toBe(true);
  });

  it("allows saving after a passed test, with a name", () => {
    const { html, isDisabled } = render({ status: "passed" });

    expect(html).toContain("The connection works");
    expect(isDisabled("Save")).toBe(false);
    expect(
      render(
        { status: "passed" },
        { values: { ...values, label: " " } },
      ).isDisabled("Save"),
    ).toBe(true);
  });

  it("shows why a test failed and keeps Save off", () => {
    const { html, isDisabled } = render({
      status: "failed",
      message: "The provider rejected this API key.",
    });

    expect(html).toContain("The provider rejected this API key.");
    expect(isDisabled("Test connection")).toBe(false);
    expect(isDisabled("Save")).toBe(true);
  });

  it("hides the key while it is typed", () => {
    expect(render({ status: "untested" }).html).toMatch(
      /<input[^>]*type="password"[^>]*id="ai-provider-key"|<input[^>]*id="ai-provider-key"[^>]*type="password"/,
    );
  });

  it("shows only the fields the provider needs", () => {
    const openai = render({ status: "untested" }).html;
    expect(openai).not.toContain("Account ID");
    expect(openai).not.toContain("Base URL");

    const cloudflare = render(
      { status: "untested" },
      { values: { ...values, provider: "cloudflare" } },
    ).html;
    expect(cloudflare).toContain("Account ID");

    const custom = render(
      { status: "untested" },
      { values: { ...values, provider: "custom" } },
    ).html;
    expect(custom).toContain("Base URL");
    expect(custom).toContain("Must start with https://");
    expect(custom).toContain("Model for the test");
  });

  it("does not ask for the Cloudflare account ID again on replace", () => {
    const hint = "Leave empty to keep the current account ID.";
    const cloudflare = { ...values, provider: "cloudflare" as const };

    const replacing = render(
      { status: "untested" },
      { values: cloudflare, isReplacing: true },
    ).html;
    expect(replacing).toMatch(/<input[^>]*id="ai-provider-account"/);
    expect(replacing).toContain(hint);

    expect(
      render({ status: "untested" }, { values: cloudflare }).html,
    ).not.toContain(hint);
    expect(
      render(
        { status: "passed" },
        { values: cloudflare, isReplacing: true },
      ).isDisabled("Save"),
    ).toBe(false);
  });
});
