import { describe, expect, it, mock } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";

import { markDefaultModelUse } from "../src/actions/conversation/markDefaultModelUse";

const target = { id: "conv_1", organizationId: "org_1" };

/** Builds the real SQL, but sends it to `query` in place of a database. */
function createDb(query = mock(async () => ({ rows: [], rowCount: 0 }))) {
  return { db: drizzle({ query } as any), query };
}

describe("markDefaultModelUse", () => {
  it("writes the note only when the chosen chat key is not active", async () => {
    const { db, query } = createDb();
    await markDefaultModelUse(target, { db } as any, null);

    expect(query).toHaveBeenCalledTimes(1);
    const [statement, values] = query.mock.calls[0] as unknown as [
      { text: string },
      unknown[],
    ];
    expect(statement.text).toContain('update "Conversation"');
    expect(statement.text).toContain("usedDefaultModel");
    expect(statement.text).toContain("exists");
    expect(statement.text).toContain('"chatCredentialId"');
    expect(statement.text).toContain('"status" <> ');
    expect(values).toEqual(
      expect.arrayContaining(["conv_1", "org_1", "active"]),
    );
  });

  it("does nothing when the own key was used", async () => {
    const { db, query } = createDb();
    await markDefaultModelUse(
      target,
      { db } as any,
      {
        getTarget: () => ({}),
      } as any,
    );

    expect(query).not.toHaveBeenCalled();
  });

  it("never fails the conversation", async () => {
    const { db } = createDb(
      mock(async () => {
        throw new Error("database down");
      }) as any,
    );

    await expect(
      markDefaultModelUse(target, { db } as any, null),
    ).resolves.toBeUndefined();
  });
});
