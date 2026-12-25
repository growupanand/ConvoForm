import { describe, expect, test } from "bun:test";

import { isLocalDatabaseUrl } from "../src/localDatabase";

describe("isLocalDatabaseUrl", () => {
  test.each([
    "postgresql://postgres:postgres@localhost:54329/convoform",
    "postgresql://postgres:postgres@127.0.0.1:5432/convoform",
    "postgresql://postgres:postgres@[::1]:5432/convoform",
    "postgresql://postgres:postgres@host.docker.internal:5432/convoform",
  ])("treats %s as local", (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(true);
  });

  test.each([
    "postgresql://user:pass@ep-example-pooler.ap-southeast-1.aws.neon.tech/app",
    "postgresql://user:pass@localhost.example.com/app",
    "postgresql://localhost:pass@db.example.com/localhost",
    "not a url",
    "",
    undefined,
  ])("does not treat %s as local", (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(false);
  });
});
