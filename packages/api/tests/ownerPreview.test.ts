import { describe, expect, it, mock } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";

const { getOrganizationFormsCountByFormId } = await import(
  "../src/actions/conversation/getOrganizationFormsCountByFormId"
);

const dialect = new PgDialect();
const OWNER_PREVIEW_SQL = `"Conversation"."metaData"->>'isOwnerPreview' is distinct from 'true'`;

type CountRow = {
  targetFormId: string;
  metaData?: Record<string, unknown>;
};

function matchesWhere(condition: unknown, row: CountRow, params: unknown[]) {
  const query = dialect.sqlToQuery(condition as never);

  const targetFormMatch = query.sql.match(/"targetForm"\."id" = \$(\d+)/);
  if (targetFormMatch) {
    const value = params[Number(targetFormMatch[1]) - 1];
    if (row.targetFormId !== value) return false;
  }

  if (query.sql.includes(OWNER_PREVIEW_SQL)) {
    return (
      row.metaData?.isOwnerPreview !== true &&
      row.metaData?.isOwnerPreview !== "true"
    );
  }

  return true;
}

function createCountDb(rows: CountRow[]) {
  let whereResult: unknown[] = [];

  const where = mock((condition: unknown) => {
    const query = dialect.sqlToQuery(condition as never);
    whereResult = rows
      .filter((row) => matchesWhere(condition, row, query.params))
      .map(() => ({ value: 1 }));
    return Promise.resolve([{ value: whereResult.length }]);
  });
  const innerJoin = mock(() => ({ innerJoin, where }));
  const from = mock(() => ({ innerJoin }));
  const select = mock(() => ({ from }));

  return { db: { select }, select, from, innerJoin, where };
}

describe("getOrganizationFormsCountByFormId", () => {
  it("counts real responses and ignores owner previews in a mixed organization", async () => {
    const { db, where } = createCountDb([
      { targetFormId: "form_1", metaData: {} },
      { targetFormId: "form_1", metaData: { isOwnerPreview: true } },
      { targetFormId: "form_1", metaData: { isOwnerPreview: false } },
      { targetFormId: "form_1", metaData: { isOwnerPreview: "true" } },
      { targetFormId: "form_2", metaData: {} },
    ]);

    const count = await getOrganizationFormsCountByFormId("form_1", {
      db,
    } as never);

    expect(count).toBe(2);
    expect(where).toHaveBeenCalledTimes(1);
  });
});
