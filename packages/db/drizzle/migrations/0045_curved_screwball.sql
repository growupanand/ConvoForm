ALTER TABLE "Form" ADD COLUMN "defaultLanguage" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "Form" ADD COLUMN "enabledLanguages" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "Form" ADD COLUMN "translations" jsonb DEFAULT '{}'::jsonb NOT NULL;