CREATE TABLE "AiFallbackUsage" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"organizationId" text NOT NULL,
	"day" date NOT NULL,
	"callCount" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "AiFallbackUsage_id_unique" UNIQUE("id")
);
--> statement-breakpoint
ALTER TABLE "AiProviderCredential" ADD COLUMN "consecutiveFailures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "AiProviderCredential" ADD COLUMN "lastFailureCode" text;--> statement-breakpoint
ALTER TABLE "AiProviderCredential" ADD COLUMN "lastFailureAt" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_ai_fallback_usage_org_day" ON "AiFallbackUsage" USING btree ("organizationId","day");