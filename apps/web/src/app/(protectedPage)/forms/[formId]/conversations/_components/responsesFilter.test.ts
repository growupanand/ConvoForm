import { describe, expect, it } from "bun:test";
import {
  describeResponsesFilter,
  getResponsesTableHref,
  matchesResponsesFilter,
  parseResponsesFilter,
} from "./responsesFilter";

const createResponse = (value: string, createdAt: Date, score = 0.9) => ({
  createdAt,
  metaData: {
    labels: {
      temperature: { value, score, provider: "test", timestamp: createdAt },
    },
  },
});

describe("responses filter", () => {
  it("survives the way through the address", () => {
    for (const since of ["2026-12-03", null]) {
      const filter = { temperature: "Hot", since } as const;
      const url = new URL(getResponsesTableHref("form_1", filter), "http://x");

      expect(url.pathname).toBe("/forms/form_1/conversations/table");
      expect(parseResponsesFilter(url.searchParams)).toEqual(filter);
    }
  });

  it("ignores unknown values", () => {
    expect(parseResponsesFilter(new URLSearchParams())).toBeNull();
    expect(
      parseResponsesFilter(new URLSearchParams("lead=Boiling")),
    ).toBeNull();
    expect(
      parseResponsesFilter(new URLSearchParams("lead=Hot&since=soon")),
    ).toEqual({ temperature: "Hot", since: null });
  });

  it("matches the temperature and the viewer's first day", () => {
    const filter = { temperature: "Hot", since: "2026-12-03" } as const;
    const firstMoment = new Date(2026, 11, 3);

    expect(
      matchesResponsesFilter(createResponse("Hot", firstMoment), filter),
    ).toBe(true);
    expect(
      matchesResponsesFilter(
        createResponse("Hot", new Date(firstMoment.getTime() - 1)),
        filter,
      ),
    ).toBe(false);
    expect(
      matchesResponsesFilter(createResponse("Cold", firstMoment), filter),
    ).toBe(false);
  });

  it("leaves out labels that the response itself does not show", () => {
    expect(
      matchesResponsesFilter(createResponse("Hot", new Date(), 0.4), {
        temperature: "Hot",
        since: null,
      }),
    ).toBe(false);
  });

  it("describes what is shown", () => {
    expect(describeResponsesFilter({ temperature: "Hot", since: null })).toBe(
      "Hot leads",
    );
    expect(
      describeResponsesFilter({ temperature: "Cold", since: "2026-12-03" }),
    ).toBe("Cold leads since Dec 3, 2026");
  });
});
