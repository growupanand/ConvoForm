ALTER TABLE "FileUpload" ALTER COLUMN "expiresAt" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "FileUpload" ADD COLUMN "durationSeconds" integer;