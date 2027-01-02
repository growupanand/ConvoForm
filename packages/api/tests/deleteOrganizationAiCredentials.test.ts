import { describe, expect, it, mock } from "bun:test";
import {
  aiConversationUsage,
  aiFallbackUsage,
  aiProviderCredential,
  organizationAiSettings,
} from "@convoform/db/src/schema";
import { deleteOrganizationAiCredentials } from "../src/actions/organization/deleteOrganizationAiCredentials";
import { authOptions } from "../src/authOptions";

describe("deleteOrganizationAiCredentials", () => {
  it("deletes settings and credentials in one transaction and keeps audits", async () => {
    const deleted: unknown[] = [];
    const tx = {
      delete: (table: unknown) => ({
        where: async () => {
          deleted.push(table);
        },
      }),
    };
    const transaction = mock(async (run: (tx: unknown) => Promise<void>) =>
      run(tx),
    );

    await deleteOrganizationAiCredentials("org_1", {
      db: { transaction } as never,
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(deleted).toEqual([
      organizationAiSettings,
      aiProviderCredential,
      aiFallbackUsage,
      aiConversationUsage,
    ]);
  });

  it("runs before an organization is deleted", () => {
    const plugin = authOptions.plugins.find(({ id }) => id === "organization");

    // `toMatchObject` with `expect.any` would replace the real hook.
    expect(
      typeof plugin?.options?.organizationHooks?.beforeDeleteOrganization,
    ).toBe("function");
  });
});
