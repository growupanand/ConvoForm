-- Delete forms that no longer have a valid user or organization.
--
-- A form is considered orphaned when either:
--   * its "userId" no longer exists in "User", or
--   * its "organizationId" no longer exists in "Organization".
--
-- Run this against the database branch you want to clean:
--
--   psql "$DATABASE_URL" -f packages/db/scripts/delete-orphaned-forms.sql
--
-- To preview without deleting, run the script through the preview SELECT and
-- then issue ROLLBACK instead of COMMIT. The transaction leaves the database
-- unchanged if it is rolled back.
--
-- Related data:
--   * Conversation, FormField, FormDesign, FormIntegration, FormSpreadsheet
--     and WebhookEndpoint cascade from Form.
--   * WebhookDelivery cascades from WebhookEndpoint.
--   * FormSpreadsheetSync cascades from Conversation/FormSpreadsheet.
--   * ChannelConnection.formId is ON DELETE SET NULL, so those rows are
--     deleted explicitly.
--   * FileUpload has no Form foreign key, so those rows are deleted explicitly.
--     If the preview reports file uploads, remove the corresponding objects
--     from file storage separately.

BEGIN;

CREATE TEMP TABLE orphaned_forms ON COMMIT DROP AS
SELECT f.id
FROM "Form" f
WHERE NOT EXISTS (
    SELECT 1
    FROM "User" u
    WHERE u.id = f."userId"
  )
  OR NOT EXISTS (
    SELECT 1
    FROM "Organization" o
    WHERE o.id = f."organizationId"
  );

-- Preview the complete blast radius before deleting anything.
SELECT
  (SELECT count(*) FROM orphaned_forms) AS forms,
  (
    SELECT count(*)
    FROM "Conversation" c
    JOIN orphaned_forms o ON o.id = c."formId"
  ) AS conversations,
  (
    SELECT count(*)
    FROM "FormField" ff
    JOIN orphaned_forms o ON o.id = ff."formId"
  ) AS form_fields,
  (
    SELECT count(*)
    FROM "FormDesign" fd
    JOIN orphaned_forms o ON o.id = fd."formId"
  ) AS form_designs,
  (
    SELECT count(*)
    FROM "FormIntegration" fi
    JOIN orphaned_forms o ON o.id = fi."formId"
  ) AS form_integrations,
  (
    SELECT count(*)
    FROM "FormSpreadsheet" fs
    JOIN orphaned_forms o ON o.id = fs."formId"
  ) AS form_spreadsheets,
  (
    SELECT count(*)
    FROM "WebhookEndpoint" we
    JOIN orphaned_forms o ON o.id = we."formId"
  ) AS webhook_endpoints,
  (
    SELECT count(*)
    FROM "ChannelConnection" cc
    JOIN orphaned_forms o ON o.id = cc."formId"
  ) AS channel_connections,
  (
    SELECT count(*)
    FROM "FileUpload" fu
    JOIN orphaned_forms o ON o.id = fu."formId"
  ) AS file_uploads;

-- These two relations do not cascade from Form.
DELETE FROM "ChannelConnection" cc
USING orphaned_forms o
WHERE cc."formId" = o.id;

DELETE FROM "FileUpload" fu
USING orphaned_forms o
WHERE fu."formId" = o.id;

-- Deleting the form cascades to its conversations, fields, designs,
-- integrations, spreadsheets and webhook endpoints.
DELETE FROM "Form" f
USING orphaned_forms o
WHERE f.id = o.id;

-- Should be 0 after a successful run.
SELECT count(*) AS remaining_orphaned_forms
FROM "Form" f
WHERE NOT EXISTS (
    SELECT 1
    FROM "User" u
    WHERE u.id = f."userId"
  )
  OR NOT EXISTS (
    SELECT 1
    FROM "Organization" o
    WHERE o.id = f."organizationId"
  );

COMMIT;

-- Optional review: forms whose user exists but is not a member of the form's
-- organization. These are not deleted by the query above because they still
-- have a valid user and organization.
--
-- SELECT
--   f.id,
--   f.name,
--   f."userId",
--   f."organizationId"
-- FROM "Form" f
-- WHERE EXISTS (
--     SELECT 1 FROM "User" u WHERE u.id = f."userId"
--   )
--   AND EXISTS (
--     SELECT 1 FROM "Organization" o WHERE o.id = f."organizationId"
--   )
--   AND NOT EXISTS (
--     SELECT 1
--     FROM "OrganizationMember" m
--     WHERE m."userId" = f."userId"
--       AND m."organizationId" = f."organizationId"
--   );
