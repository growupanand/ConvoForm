import { describe, expect, it } from "bun:test";
import { TRPCError } from "@trpc/server";
import {
  GENERIC_ERROR_MESSAGE,
  PublicError,
  describeErrorForLog,
  getPublicErrorMessage,
} from "../src/lib/publicError";

const queryError = new Error(
  'Failed query: select "email" from "User"\nparams: ada@example.com',
  { cause: new Error("connection refused") },
);

describe("getPublicErrorMessage", () => {
  it("hides messages that were not written for the caller", () => {
    const wrapped = new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: queryError.message,
      cause: queryError,
    });

    for (const error of [queryError, wrapped, "text", null]) {
      expect(getPublicErrorMessage(error)).toBe(GENERIC_ERROR_MESSAGE);
    }
  });

  it("keeps messages that were written for the caller", () => {
    const publicError = new PublicError("The file has expired");

    expect(getPublicErrorMessage(publicError)).toBe("The file has expired");
    expect(
      getPublicErrorMessage(
        new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: publicError.message,
          cause: publicError,
        }),
      ),
    ).toBe("The file has expired");
    expect(
      getPublicErrorMessage(
        new TRPCError({ code: "NOT_FOUND", message: "Form not found" }),
      ),
    ).toBe("Form not found");
  });
});

describe("describeErrorForLog", () => {
  it("leaves the values of a failed query out", () => {
    const details = describeErrorForLog(queryError);

    expect(details.message).toContain("Failed query");
    expect(details.cause).toBe("connection refused");
    expect(JSON.stringify(details)).not.toContain("ada@example.com");
  });
});

describe("tRPC error formatter", () => {
  it("returns a generic message for a failed query", async () => {
    const { createTRPCRouter, publicProcedure } = await import("../src/trpc");
    const { fetchRequestHandler } = await import("@trpc/server/adapters/fetch");

    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router: createTRPCRouter({
        fail: publicProcedure.query(() => {
          throw queryError;
        }),
      }),
      req: new Request("http://localhost/api/trpc/fail"),
      createContext: () => ({}) as never,
    });
    const body = await response.text();

    expect(body).toContain(GENERIC_ERROR_MESSAGE);
    expect(body).not.toContain("Failed query");
  });
});
