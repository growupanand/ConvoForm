-- Materialize inherited designs into each screen's own row, dedupe rows per
-- screen, and add the unique index used by formDesign.create upserts. The
-- shared default-screen row stays until the destructive 0049 cleanup.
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
DELETE FROM "FormDesign" AS fd
USING "FormDesign" AS keep
WHERE fd."formId" = keep."formId"
  AND fd."screenType" = keep."screenType"
  AND (
    keep."createdAt" < fd."createdAt"
    OR (keep."createdAt" = fd."createdAt" AND keep."id" < fd."id")
  );--> statement-breakpoint
CREATE UNIQUE INDEX "form_design_form_screen_unique" ON "FormDesign" USING btree ("formId","screenType");
