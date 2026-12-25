import { db, eq } from "@convoform/db";
import { isLocalDatabaseUrl } from "@convoform/db/src/localDatabase";
import {
  form,
  formDesign,
  formField,
  formVersion,
} from "@convoform/db/src/schema";
import {
  DEFAULT_FORM_DESIGN,
  FORM_SECTIONS_ENUMS_VALUES,
} from "@convoform/db/src/schema/formDesigns/constants";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";

import { getTestUserSession } from "./utils/auth";

/** The landing page and `/view/demo` load the form with this id. */
const DEMO_FORM_ID = "demo";

const DEMO_FIELDS = [
  {
    fieldName: "Full name",
    fieldDescription: "The respondent's full name",
  },
  {
    fieldName: "Work email",
    fieldDescription: "An email address we can reply to",
  },
  {
    fieldName: "Project goals",
    fieldDescription: "What the respondent wants to achieve with their project",
  },
];

/** Creates the published demo form, owned by the shared e2e test user. */
async function seedDemoForm() {
  const { id: userId, organizationId } = await getTestUserSession();

  return db.transaction(async (tx) => {
    const [savedForm] = await tx
      .insert(form)
      .values({
        id: DEMO_FORM_ID,
        userId,
        organizationId,
        name: "Project inquiry",
        overview:
          "Collect the name, email and project goals of people interested in working with us.",
        welcomeScreenTitle: "Tell us about your project",
        welcomeScreenMessage: "It takes about a minute.",
        welcomeScreenCTALabel: "Get started",
        isPublished: true,
      })
      .onConflictDoNothing({ target: form.id })
      .returning();

    if (!savedForm) {
      return false;
    }

    const savedFields = await tx
      .insert(formField)
      .values(
        DEMO_FIELDS.map((field) => ({
          ...field,
          formId: savedForm.id,
          fieldConfiguration: {
            inputType: "text" as const,
            inputConfiguration: {},
          },
        })),
      )
      .returning();

    const formFieldsOrders = savedFields.map((field) => field.id);
    const [orderedForm] = await tx
      .update(form)
      .set({ formFieldsOrders })
      .where(eq(form.id, savedForm.id))
      .returning();
    if (!orderedForm) {
      throw new Error("Failed to save the demo form field order.");
    }

    const savedDesigns = await tx
      .insert(formDesign)
      .values(
        FORM_SECTIONS_ENUMS_VALUES.map((screenType) => ({
          formId: savedForm.id,
          organizationId,
          screenType,
          ...DEFAULT_FORM_DESIGN,
          theme: null,
        })),
      )
      .returning();

    const snapshot = buildFormVersionSnapshot(
      orderedForm,
      savedFields,
      savedDesigns,
    );
    await tx.insert(formVersion).values({
      formId: savedForm.id,
      versionNumber: 1,
      publishedAt: savedForm.publishedAt ?? new Date(),
      publishedBy: userId,
      snapshot,
      snapshotHash: hashFormVersionSnapshot(snapshot),
    });

    return true;
  });
}

async function main() {
  if (!isLocalDatabaseUrl(process.env.DATABASE_URL)) {
    throw new Error(
      "Refusing to seed: DATABASE_URL is not a local database. Run `bun run db:local` from the repo root.",
    );
  }

  const created = await seedDemoForm();
  console.log(
    created
      ? "Created the published `demo` form."
      : "The `demo` form already exists.",
  );
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
