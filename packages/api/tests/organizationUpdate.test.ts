import { afterEach, describe, expect, it } from "bun:test";
import { db, eq } from "@convoform/db";
import { isLocalDatabaseUrl } from "@convoform/db/src/localDatabase";
import { auditLog, form, organization } from "@convoform/db/src/schema";

import { testAuth } from "../src/auth.test-utils";

const cleanups: Array<() => Promise<void>> = [];

type OrganizationRole = "owner" | "admin" | "member";

async function createOrganizationFixture(role: OrganizationRole) {
  const test = (await testAuth.$context).test;
  if (
    !test.createOrganization ||
    !test.saveOrganization ||
    !test.addMember ||
    !test.deleteOrganization
  ) {
    throw new Error("The Better Auth organization plugin is not loaded.");
  }

  const unique = crypto.randomUUID();
  const slug = `org-update-${role}-${unique}`;
  const user = await test.saveUser(
    test.createUser({
      email: `org-update-${role}-${unique}@example.com`,
      name: `Organization ${role}`,
    }),
  );
  const organizationId = await (async () => {
    try {
      const savedOrganization = await test.saveOrganization(
        test.createOrganization({
          name: "Original Organization",
          slug,
        }),
      );
      const savedOrganizationId = String(savedOrganization.id);

      await test.addMember({
        userId: user.id,
        organizationId: savedOrganizationId,
        role,
      });

      return savedOrganizationId;
    } catch (error) {
      await test.deleteUser(user.id);
      throw error;
    }
  })();

  const headers = await test.getAuthHeaders({
    userId: user.id,
    session: { activeOrganizationId: organizationId },
  });

  cleanups.push(async () => {
    await test.deleteOrganization?.(organizationId);
    await db.delete(form).where(eq(form.organizationId, organizationId));
    await db
      .delete(auditLog)
      .where(eq(auditLog.organizationId, organizationId));
    await test.deleteUser(user.id);
  });

  return { organizationId, slug, headers, userId: user.id };
}

function readAuditLog(organizationId: string) {
  return db
    .select({
      action: auditLog.action,
      userId: auditLog.userId,
      targetId: auditLog.targetId,
    })
    .from(auditLog)
    .where(eq(auditLog.organizationId, organizationId));
}

async function readOrganization(organizationId: string) {
  const storedOrganization = await db.query.organization.findFirst({
    where: eq(organization.id, organizationId),
  });
  if (!storedOrganization) {
    throw new Error(`Organization ${organizationId} was not found`);
  }
  return storedOrganization;
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) {
    await cleanup();
  }
});

// These tests write real rows, so they only run against a local database. Use
// `bun run with:local-db bun run test` to include them.
describe.skipIf(!isLocalDatabaseUrl(process.env.DATABASE_URL))(
  "organization update authorization",
  () => {
    for (const role of ["admin", "member"] as const) {
      it(`forbids an organization ${role} from renaming the organization`, async () => {
        const { organizationId, slug, headers } =
          await createOrganizationFixture(role);

        await expect(
          testAuth.api.updateOrganization({
            body: {
              organizationId,
              data: { name: "Renamed By Admin" },
            },
            headers,
          }),
        ).rejects.toMatchObject({
          status: "FORBIDDEN",
          statusCode: 403,
          body: {
            code: "YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION",
            message: "You are not allowed to update this organization",
          },
        });

        expect(await readAuditLog(organizationId)).toEqual([]);
        const storedOrganization = await readOrganization(organizationId);
        expect(storedOrganization.name).toBe("Original Organization");
        expect(storedOrganization.slug).toBe(slug);
      });
    }

    it("persists a trimmed name for an owner and leaves the slug unchanged", async () => {
      const { organizationId, slug, headers, userId } =
        await createOrganizationFixture("owner");

      const updatedOrganization = await testAuth.api.updateOrganization({
        body: {
          organizationId,
          data: { name: "  Renamed Organization  " },
        },
        headers,
      });

      expect(updatedOrganization).toMatchObject({
        id: organizationId,
        name: "Renamed Organization",
        slug,
      });

      const storedOrganization = await readOrganization(organizationId);
      expect(storedOrganization.name).toBe("Renamed Organization");
      expect(storedOrganization.slug).toBe(slug);
      expect(await readAuditLog(organizationId)).toEqual([
        {
          action: "organization.update",
          userId,
          targetId: organizationId,
        },
      ]);
    });

    it("closes the forms of an organization that is deleted", async () => {
      const { organizationId, headers, userId } =
        await createOrganizationFixture("owner");
      const [openForm] = await db
        .insert(form)
        .values({
          name: "Open form",
          overview: "Open form",
          welcomeScreenTitle: "Hello",
          welcomeScreenMessage: "Hello",
          welcomeScreenCTALabel: "Start",
          formFieldsOrders: [],
          userId,
          organizationId,
          isPublished: true,
        })
        .returning({ id: form.id });

      await testAuth.api.deleteOrganization({
        body: { organizationId },
        headers,
      });

      const [closedForm] = await db
        .select({ isPublished: form.isPublished })
        .from(form)
        .where(eq(form.id, String(openForm?.id)));
      expect(closedForm).toEqual({ isPublished: false });
      expect(await readAuditLog(organizationId)).toMatchObject([
        { action: "organization.delete", userId },
      ]);
    });

    it("rejects a whitespace-only name for an owner without writing", async () => {
      const { organizationId, slug, headers } =
        await createOrganizationFixture("owner");

      await expect(
        testAuth.api.updateOrganization({
          body: {
            organizationId,
            data: { name: "   " },
          },
          headers,
        }),
      ).rejects.toMatchObject({
        status: "BAD_REQUEST",
        statusCode: 400,
        body: {
          code: "INVALID_ORGANIZATION_NAME",
          message: "Organization name cannot be empty",
        },
      });

      const storedOrganization = await readOrganization(organizationId);
      expect(storedOrganization.name).toBe("Original Organization");
      expect(storedOrganization.slug).toBe(slug);
    });
  },
);
