import { describe, expect, it } from "bun:test";

import { mergeConversationMetaDataForPatch } from "../src/actions/conversation/mergeConversationMetaDataForPatch";

describe("mergeConversationMetaDataForPatch", () => {
  const existingInsights = {
    tldr: "saved",
    externalQueries: [],
    userTone: "neutral" as const,
    userSentiment: "neutral" as const,
    generatedAt: new Date("2026-10-30T17:19:21.000Z"),
  };

  it("keeps existing insights when the client patch omits them", () => {
    const merged = mergeConversationMetaDataForPatch(
      { isOwnerPreview: false },
      { insights: existingInsights },
    );

    expect(merged.insights).toEqual(existingInsights);
    expect(merged.isOwnerPreview).toBe(false);
  });

  it("uses incoming insights when the client sends them", () => {
    const incomingInsights = {
      ...existingInsights,
      tldr: "from client",
    };

    const merged = mergeConversationMetaDataForPatch(
      { insights: incomingInsights },
      { insights: existingInsights },
    );

    expect(merged.insights?.tldr).toBe("from client");
  });

  it("keeps server-written labels when the client patch omits them", () => {
    const labels = {
      tone: {
        value: "casual",
        score: 0.9,
        provider: "cloudflare-clef",
        timestamp: new Date("2026-10-30T17:19:22.000Z"),
      },
    };

    const merged = mergeConversationMetaDataForPatch(
      { isOwnerPreview: false },
      { insights: existingInsights, labels },
    );

    expect(merged.labels).toEqual(labels);
    expect(merged.insights).toEqual(existingInsights);
  });

  it("keeps captured tracking params when the client patch omits them", () => {
    const merged = mergeConversationMetaDataForPatch(
      { isOwnerPreview: false },
      { trackingParams: { advisor_code: "RAVI01" } },
    );

    expect(merged.trackingParams).toEqual({ advisor_code: "RAVI01" });
  });

  it("keeps the stored owner preview flag when the client patch omits it", () => {
    const merged = mergeConversationMetaDataForPatch(
      {},
      { isOwnerPreview: true },
    );

    expect(merged.isOwnerPreview).toBe(true);
  });

  it("lets only the server note that the default model answered", () => {
    expect(
      mergeConversationMetaDataForPatch({ usedDefaultModel: true }, {}),
    ).toEqual({});
    expect(
      mergeConversationMetaDataForPatch({}, {}, { usedDefaultModel: true }),
    ).toEqual({ usedDefaultModel: true });
    // Once noted, a later answer on the own key does not remove it.
    expect(
      mergeConversationMetaDataForPatch({}, { usedDefaultModel: true }),
    ).toEqual({ usedDefaultModel: true });
  });

  it("uses the incoming owner preview flag when the client patch includes it", () => {
    const merged = mergeConversationMetaDataForPatch(
      { isOwnerPreview: false },
      { isOwnerPreview: true },
    );

    expect(merged.isOwnerPreview).toBe(false);
  });
});
