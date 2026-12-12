import { describe, expect, it } from "bun:test";
import { formatFileSize } from "./storage";

describe("formatFileSize", () => {
  it("rounds to whole units", () => {
    expect(formatFileSize(0)).toBe("0 Bytes");
    expect(formatFileSize(1023)).toBe("1023 Bytes");
    expect(formatFileSize(1024)).toBe("1 KB");
    expect(formatFileSize(55.24 * 1024)).toBe("55 KB");
    expect(formatFileSize(246.55 * 1024)).toBe("247 KB");
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe("2 MB");
  });

  it("rolls over to the next unit when rounding would show 1024", () => {
    expect(formatFileSize(1023.6 * 1024)).toBe("1 MB");
  });

  it("handles invalid values", () => {
    expect(formatFileSize(Number.NaN)).toBe("0 Bytes");
    expect(formatFileSize(-1)).toBe("0 Bytes");
  });
});
