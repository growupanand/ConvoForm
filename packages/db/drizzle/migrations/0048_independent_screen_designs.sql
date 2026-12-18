-- Materialize inherited designs into each screen's own row before removing the
-- shared default-screen row.
UPDATE "FormDesign" AS fd
SET
  "backgroundColor" = COALESCE(def."backgroundColor", '#F9FAFB'),
  "fontColor" = COALESCE(def."fontColor", '#020817'),
  "theme" = def."theme",
  "updatedAt" = NOW()
FROM "Form" AS f
LEFT JOIN LATERAL (
  SELECT d."backgroundColor", d."fontColor", d."theme"
  FROM "FormDesign" AS d
  WHERE d."formId" = f."id" AND d."screenType" = 'default-screen'
  ORDER BY d."createdAt" ASC, d."id" ASC
  LIMIT 1
) AS def ON TRUE
WHERE fd."formId" = f."id"
  AND fd."screenType" <> 'default-screen'
  AND fd."useDefaultDesign" = true;--> statement-breakpoint
INSERT INTO "FormDesign" (
  "id",
  "createdAt",
  "updatedAt",
  "screenType",
  "backgroundColor",
  "fontColor",
  "formId",
  "organizationId",
  "theme"
)
SELECT
  md5(random()::text || clock_timestamp()::text || f."id" || s.screen_type),
  NOW(),
  NOW(),
  s.screen_type::formsectionsenum,
  def."backgroundColor",
  def."fontColor",
  f."id",
  f."organizationId",
  def."theme"
FROM "Form" AS f
JOIN LATERAL (
  SELECT d."backgroundColor", d."fontColor", d."theme"
  FROM "FormDesign" AS d
  WHERE d."formId" = f."id" AND d."screenType" = 'default-screen'
  ORDER BY d."createdAt" ASC, d."id" ASC
  LIMIT 1
) AS def ON TRUE
CROSS JOIN (
  VALUES ('landing-screen'), ('questions-screen'), ('ending-screen')
) AS s(screen_type)
WHERE NOT EXISTS (
  SELECT 1
  FROM "FormDesign" AS existing
  WHERE existing."formId" = f."id"
    AND existing."screenType"::text = s.screen_type
);--> statement-breakpoint
DELETE FROM "FormDesign" WHERE "screenType" = 'default-screen';--> statement-breakpoint
ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."formsectionsenum";--> statement-breakpoint
CREATE TYPE "public"."formsectionsenum" AS ENUM('landing-screen', 'questions-screen', 'ending-screen');--> statement-breakpoint
ALTER TABLE "FormDesign" ALTER COLUMN "screenType" SET DATA TYPE "public"."formsectionsenum" USING "screenType"::"public"."formsectionsenum";--> statement-breakpoint
ALTER TABLE "FormDesign" DROP COLUMN "useDefaultDesign";
