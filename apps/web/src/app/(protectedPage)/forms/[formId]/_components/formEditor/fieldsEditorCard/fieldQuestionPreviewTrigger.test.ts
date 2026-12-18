import { describe, expect, it } from "bun:test";
import { shouldRequestFieldQuestionPreview } from "./fieldQuestionPreviewTrigger";

const base = {
  isOpen: true,
  canPreview: true,
  contentKey: "field_1:en:hash-b",
  lastSuccessKey: "field_1:en:hash-a",
  inFlightKey: null as string | null,
};

describe("field question preview trigger", () => {
  it("requests once on blur when the content changed since the last success", () => {
    expect(shouldRequestFieldQuestionPreview({ ...base, reason: "blur" })).toBe(
      true,
    );
  });

  it("requests on the first blur even when nothing has succeeded yet", () => {
    expect(
      shouldRequestFieldQuestionPreview({
        ...base,
        reason: "blur",
        lastSuccessKey: null,
      }),
    ).toBe(true);
  });

  it("does not request on blur when the content is unchanged", () => {
    expect(
      shouldRequestFieldQuestionPreview({
        ...base,
        reason: "blur",
        lastSuccessKey: base.contentKey,
      }),
    ).toBe(false);
  });

  it("requests on Regenerate even when the content is unchanged", () => {
    expect(
      shouldRequestFieldQuestionPreview({
        ...base,
        reason: "manual",
        lastSuccessKey: base.contentKey,
      }),
    ).toBe(true);
  });

  it("never requests while closed, while the field is empty, or while this content is already in flight", () => {
    expect(
      shouldRequestFieldQuestionPreview({
        ...base,
        reason: "blur",
        isOpen: false,
      }),
    ).toBe(false);
    expect(
      shouldRequestFieldQuestionPreview({
        ...base,
        reason: "blur",
        canPreview: false,
      }),
    ).toBe(false);
    expect(
      shouldRequestFieldQuestionPreview({
        ...base,
        reason: "blur",
        inFlightKey: base.contentKey,
      }),
    ).toBe(false);
    expect(
      shouldRequestFieldQuestionPreview({
        ...base,
        reason: "manual",
        inFlightKey: base.contentKey,
      }),
    ).toBe(false);
  });
});
