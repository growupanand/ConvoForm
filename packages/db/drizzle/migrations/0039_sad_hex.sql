CREATE TABLE "FormSpreadsheet" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"formId" text NOT NULL,
	"organizationId" text NOT NULL,
	"sourceType" text NOT NULL,
	"spreadsheetId" text,
	"spreadsheetName" text,
	"tabTitle" text NOT NULL,
	"sheetId" integer,
	"integrationId" text,
	"excelFileName" text,
	"excelStoredPath" text,
	"excelFileSize" integer,
	"headerRow" integer NOT NULL,
	"columnMapping" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"lastSyncError" text,
	"lastSyncErrorAt" timestamp,
	CONSTRAINT "FormSpreadsheet_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE TABLE "FormSpreadsheetSync" (
	"id" text PRIMARY KEY NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"formSpreadsheetId" text NOT NULL,
	"conversationId" text NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"syncedAt" timestamp,
	CONSTRAINT "FormSpreadsheetSync_id_unique" UNIQUE("id")
);
--> statement-breakpoint
ALTER TABLE "FormSpreadsheet" ADD CONSTRAINT "FormSpreadsheet_formId_Form_id_fk" FOREIGN KEY ("formId") REFERENCES "public"."Form"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "FormSpreadsheet" ADD CONSTRAINT "FormSpreadsheet_integrationId_Integration_id_fk" FOREIGN KEY ("integrationId") REFERENCES "public"."Integration"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FormSpreadsheetSync" ADD CONSTRAINT "FormSpreadsheetSync_formSpreadsheetId_FormSpreadsheet_id_fk" FOREIGN KEY ("formSpreadsheetId") REFERENCES "public"."FormSpreadsheet"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "FormSpreadsheetSync" ADD CONSTRAINT "FormSpreadsheetSync_conversationId_Conversation_id_fk" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_form_spreadsheet_form_id" ON "FormSpreadsheet" USING btree ("formId");--> statement-breakpoint
CREATE INDEX "idx_form_spreadsheet_org" ON "FormSpreadsheet" USING btree ("organizationId");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_form_spreadsheet_sync_source_conversation" ON "FormSpreadsheetSync" USING btree ("formSpreadsheetId","conversationId");--> statement-breakpoint
CREATE INDEX "idx_form_spreadsheet_sync_source_status" ON "FormSpreadsheetSync" USING btree ("formSpreadsheetId","status");