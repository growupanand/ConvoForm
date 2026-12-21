CREATE TABLE "FormVersion" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"formId" text NOT NULL,
	"versionNumber" integer NOT NULL,
	"publishedAt" timestamp DEFAULT now() NOT NULL,
	"publishedBy" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"snapshotHash" text NOT NULL,
	CONSTRAINT "FormVersion_id_unique" UNIQUE("id")
);
--> statement-breakpoint
ALTER TABLE "Conversation" ADD COLUMN "formVersionId" text;--> statement-breakpoint
ALTER TABLE "FormVersion" ADD CONSTRAINT "FormVersion_formId_Form_id_fk" FOREIGN KEY ("formId") REFERENCES "public"."Form"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "form_version_number_unique" ON "FormVersion" USING btree ("formId","versionNumber");--> statement-breakpoint
CREATE INDEX "idx_form_version_form_id" ON "FormVersion" USING btree ("formId");--> statement-breakpoint
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_formVersionId_FormVersion_id_fk" FOREIGN KEY ("formVersionId") REFERENCES "public"."FormVersion"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "idx_conversation_form_version" ON "Conversation" USING btree ("formVersionId");
-- After applying this migration, run `bun run backfill:form-versions` (idempotent)
-- to create v1 snapshots for every open form that predates versioning.