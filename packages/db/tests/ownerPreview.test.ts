import { describe, expect, it } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";

import { conversation, notOwnerPreview } from "../src/schema";

const dialect = new PgDialect();

describe("notOwnerPreview", () => {
  it("compiles to a predicate that excludes only isOwnerPreview = true", () => {
    const { sql, params } = dialect.sqlToQuery(notOwnerPreview(conversation));

    expect(sql).toBe(
      `"Conversation"."metaData"->>'isOwnerPreview' is distinct from 'true'`,
    );
    expect(params).toEqual([]);
  });
});
