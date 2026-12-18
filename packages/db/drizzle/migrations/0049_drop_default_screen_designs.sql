-- One-way cleanup after the new build is deployed:
-- keep the oldest row per screen, remove the shared default-screen rows, and
-- enforce one design row per (formId, screenType).
DELETE FROM "FormDesign" AS fd
USING "FormDesign" AS keep
WHERE fd."formId" = keep."formId"
  AND fd."screenType" = keep."screenType"
  AND (
    keep."createdAt" < fd."createdAt"
    OR (keep."createdAt" = fd."createdAt" AND keep."id" < fd."id")
  );--> statement-breakpoint
DELETE FROM "FormDesign" WHERE "screenType" = 'default-screen';--> statement-breakpoint
ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."formsectionsenum";--> statement-breakpoint
CREATE TYPE "public"."formsectionsenum" AS ENUM('landing-screen', 'questions-screen', 'ending-screen');--> statement-breakpoint
ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE "public"."formsectionsenum" USING "screenType"::"public"."formsectionsenum";--> statement-breakpoint
CREATE UNIQUE INDEX "form_design_form_screen_unique" ON "FormDesign" USING btree ("formId","screenType");--> statement-breakpoint
ALTER TABLE "FormDesign" DROP COLUMN "useDefaultDesign";
