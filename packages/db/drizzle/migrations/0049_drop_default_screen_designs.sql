DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'formsectionsenum' AND e.enumlabel = 'default-screen'
  ) THEN
    DELETE FROM "FormDesign" WHERE "screenType"::text = 'default-screen';
    ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE text;
    DROP TYPE "public"."formsectionsenum";
    CREATE TYPE "public"."formsectionsenum" AS ENUM('landing-screen','questions-screen','ending-screen');
    ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE "public"."formsectionsenum"
      USING "screenType"::"public"."formsectionsenum";
  END IF;
END $$;
--> statement-breakpoint
DELETE FROM "FormDesign" AS fd USING "FormDesign" AS keep
WHERE fd."formId" = keep."formId" AND fd."screenType" = keep."screenType"
  AND (keep."createdAt" < fd."createdAt"
    OR (keep."createdAt" = fd."createdAt" AND keep."id" < fd."id"));
--> statement-breakpoint
ALTER TABLE "FormDesign" DROP COLUMN IF EXISTS "useDefaultDesign";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "form_design_form_screen_unique" ON "FormDesign" USING btree ("formId", "screenType");