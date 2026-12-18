-- One-way cleanup after the new build is deployed: remove the shared
-- default-screen rows, swap the enum, and drop useDefaultDesign. The
-- unique index already exists from 0048.
DELETE FROM "FormDesign" WHERE "screenType" = 'default-screen';--> statement-breakpoint
ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."formsectionsenum";--> statement-breakpoint
CREATE TYPE "public"."formsectionsenum" AS ENUM('landing-screen', 'questions-screen', 'ending-screen');--> statement-breakpoint
ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE "public"."formsectionsenum" USING "screenType"::"public"."formsectionsenum";--> statement-breakpoint
ALTER TABLE "FormDesign" DROP COLUMN "useDefaultDesign";
