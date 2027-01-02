import { describe, expect, it } from "bun:test";
import { createFormImportResponse } from "./formImportPage";

describe("form import popup page", () => {
  it("posts the token to its own origin only", async () => {
    const response = createFormImportResponse("token-1");
    const html = await response.text();

    expect(html).toContain('"token":"token-1"');
    expect(html).toContain(", window.location.origin)");
    expect(html).not.toContain("'*'");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("does not let a value break out of the script", async () => {
    const html = await createFormImportResponse(
      "</script><script>alert(1)</script>",
    ).text();

    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });
});
