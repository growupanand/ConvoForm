CREATE TABLE "AuditLog" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"organizationId" text,
	"userId" text,
	"action" text NOT NULL,
	"targetId" text,
	"details" jsonb,
	CONSTRAINT "AuditLog_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE INDEX "idx_audit_log_org_created_at" ON "AuditLog" USING btree ("organizationId","createdAt");--> statement-breakpoint
CREATE INDEX "idx_audit_log_user_created_at" ON "AuditLog" USING btree ("userId","createdAt");