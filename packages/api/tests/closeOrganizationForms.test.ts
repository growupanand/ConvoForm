import { describe, expect, it } from "bun:test";
import {
  channelConnection,
  form,
  formIntegration,
  webhookEndpoint,
} from "@convoform/db/src/schema";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { closeOrganizationForms } from "../src/actions/organization/closeOrganizationForms";

describe("closeOrganizationForms", () => {
  it("turns off everything that collects or sends data, for one organization", async () => {
    const updates: { table: unknown; values: object; params: unknown[] }[] = [];
    const tx = {
      update: (table: unknown) => ({
        set: (values: object) => ({
          where: async (condition: SQL) => {
            updates.push({ table, values, params: toParams(condition) });
          },
        }),
      }),
      select: () => ({
        from: () => ({ where: (condition: SQL) => condition }),
      }),
    };
    const db = { transaction: (run: (tx: unknown) => unknown) => run(tx) };

    await closeOrganizationForms("org_1", { db } as never);

    expect(updates.map(({ table }) => table)).toEqual([
      form,
      channelConnection,
      webhookEndpoint,
      formIntegration,
    ]);
    expect(updates[0]?.values).toMatchObject({ isPublished: false });
    for (const { values } of updates.slice(1)) {
      expect(values).toMatchObject({ enabled: false });
    }
    for (const { params } of updates) expect(params).toEqual(["org_1"]);
  });
});

function toParams(condition: SQL) {
  return new PgDialect().sqlToQuery(condition).params;
}
