CREATE TABLE "AiConversationUsage" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"organizationId" text NOT NULL,
	"day" date NOT NULL,
	"startedCount" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "AiConversationUsage_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_ai_conversation_usage_org_day" ON "AiConversationUsage" USING btree ("organizationId","day");