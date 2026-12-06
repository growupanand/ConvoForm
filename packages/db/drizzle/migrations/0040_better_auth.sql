-- Migrate the existing Clerk-mirrored auth tables in place so every
-- user/organization id already referenced by forms, responses, integrations
-- and analytics stays stable.
--
-- Some deployments were created with drizzle-kit push and only have primary
-- keys, not every legacy unique constraint. The drops below therefore use
-- IF EXISTS. Duplicate organizations, memberships and normalized slugs are
-- deduplicated deterministically before their new primary/unique keys are
-- added. Duplicate user emails cannot be merged safely, so they abort the
-- migration with a clear error.

-- Preflight: these two conflicts cannot be repaired without a product decision.
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "User" GROUP BY "userId" HAVING count(*) > 1
	) THEN
		RAISE EXCEPTION 'Cannot promote User.userId to the primary key: duplicate user ids exist.';
	END IF;

	IF EXISTS (
		SELECT 1 FROM "User" GROUP BY lower(btrim("email")) HAVING count(*) > 1
	) THEN
		RAISE EXCEPTION 'Cannot add the unique email constraint: duplicate user emails exist. Deduplicate the User table and run the migration again.';
	END IF;
END $$;--> statement-breakpoint

ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_id_unique";--> statement-breakpoint
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_userId_unique";--> statement-breakpoint
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_pkey";--> statement-breakpoint
ALTER TABLE "User" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "User" RENAME COLUMN "userId" TO "id";--> statement-breakpoint
ALTER TABLE "User" ADD CONSTRAINT "User_pkey" PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "name" text;--> statement-breakpoint
UPDATE "User"
SET "name" = COALESCE(
	NULLIF(btrim(concat_ws(' ', "firstName", "lastName")), ''),
	NULLIF(split_part("email", '@', 1), ''),
	'User'
);--> statement-breakpoint
ALTER TABLE "User" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "emailVerified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "User" SET "emailVerified" = true;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "image" text;--> statement-breakpoint
UPDATE "User" SET "image" = "imageUrl";--> statement-breakpoint
ALTER TABLE "User" DROP COLUMN "firstName";--> statement-breakpoint
ALTER TABLE "User" DROP COLUMN "lastName";--> statement-breakpoint
ALTER TABLE "User" DROP COLUMN "imageUrl";--> statement-breakpoint
UPDATE "User" SET "email" = lower(btrim("email"));--> statement-breakpoint
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_email_unique";--> statement-breakpoint
ALTER TABLE "User" ADD CONSTRAINT "User_email_unique" UNIQUE("email");--> statement-breakpoint

-- Keep one row per organizationId. Prefer a row with a usable slug, then the
-- oldest row, so the surviving name/slug is deterministic.
DELETE FROM "Organization" AS duplicate
USING (
	SELECT "id"
	FROM (
		SELECT
			"id",
			row_number() OVER (
				PARTITION BY "organizationId"
				ORDER BY
					("slug" IS NULL OR btrim("slug") = ''),
					"createdAt",
					"id"
			) AS row_number
		FROM "Organization"
	) AS ranked
	WHERE ranked.row_number > 1
) AS duplicates
WHERE duplicate."id" = duplicates."id";--> statement-breakpoint

ALTER TABLE "Organization" DROP CONSTRAINT IF EXISTS "Organization_id_unique";--> statement-breakpoint
ALTER TABLE "Organization" DROP CONSTRAINT IF EXISTS "Organization_pkey";--> statement-breakpoint
ALTER TABLE "Organization" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "Organization" RENAME COLUMN "organizationId" TO "id";--> statement-breakpoint
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_pkey" PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "Organization" ADD COLUMN "logo" text;--> statement-breakpoint
ALTER TABLE "Organization" ADD COLUMN "metadata" text;--> statement-breakpoint
ALTER TABLE "Organization" ADD COLUMN "isPersonal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "Organization"
SET "slug" = regexp_replace(lower(btrim("slug")), '[^a-z0-9]+', '-', 'g')
WHERE "slug" IS NOT NULL AND btrim("slug") <> '';--> statement-breakpoint
UPDATE "Organization"
SET "slug" = regexp_replace("slug", '^-+|-+$', '', 'g');--> statement-breakpoint
UPDATE "Organization"
SET "slug" = 'org-' || md5("id")
WHERE "slug" IS NULL OR btrim("slug") = '';--> statement-breakpoint
-- Normalization can collapse two different legacy slugs into one. Keep the
-- oldest and give every other row a deterministic suffix.
WITH ranked AS (
	SELECT
		"id",
		"slug",
		row_number() OVER (
			PARTITION BY "slug"
			ORDER BY "createdAt", "id"
		) AS row_number
	FROM "Organization"
)
UPDATE "Organization" AS organization
SET "slug" = left(ranked."slug", 48) || '-' || left(md5(organization."id"), 8)
FROM ranked
WHERE
	organization."id" = ranked."id"
	AND ranked.row_number > 1;--> statement-breakpoint
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "Organization" GROUP BY "slug" HAVING count(*) > 1
	) THEN
		RAISE EXCEPTION 'Cannot add the unique slug constraint: duplicate organization slugs remain after normalization.';
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "Organization" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "Organization" DROP CONSTRAINT IF EXISTS "Organization_slug_unique";--> statement-breakpoint
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_slug_unique" UNIQUE("slug");--> statement-breakpoint

-- Keep one membership per user/organization. Prefer the strongest role, then
-- the oldest row, so a retried webhook cannot leave two memberships behind.
DELETE FROM "OrganizationMember" AS duplicate
USING (
	SELECT "id"
	FROM (
		SELECT
			"id",
			row_number() OVER (
				PARTITION BY "userId", "organizationId"
				ORDER BY
					CASE "role"
						WHEN 'owner' THEN 0
						WHEN 'org:admin' THEN 0
						WHEN 'admin' THEN 1
						WHEN 'org:member' THEN 2
						WHEN 'member' THEN 2
						ELSE 3
					END,
					"createdAt",
					"id"
			) AS row_number
		FROM "OrganizationMember"
	) AS ranked
	WHERE ranked.row_number > 1
) AS duplicates
WHERE duplicate."id" = duplicates."id";--> statement-breakpoint

ALTER TABLE "OrganizationMember" DROP CONSTRAINT IF EXISTS "OrganizationMember_id_unique";--> statement-breakpoint
ALTER TABLE "OrganizationMember" DROP CONSTRAINT IF EXISTS "OrganizationMember_pkey";--> statement-breakpoint
ALTER TABLE "OrganizationMember" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "OrganizationMember" RENAME COLUMN "memberId" TO "id";--> statement-breakpoint
ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_pkey" PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "OrganizationMember" ALTER COLUMN "role" SET DEFAULT 'member';--> statement-breakpoint
UPDATE "OrganizationMember" SET "role" = 'owner' WHERE "role" = 'org:admin';--> statement-breakpoint
UPDATE "OrganizationMember" SET "role" = 'member' WHERE "role" = 'org:member';--> statement-breakpoint

CREATE TABLE "Account" (
	"id" text PRIMARY KEY NOT NULL,
	"accountId" text NOT NULL,
	"providerId" text NOT NULL,
	"userId" text NOT NULL,
	"accessToken" text,
	"refreshToken" text,
	"idToken" text,
	"accessTokenExpiresAt" timestamp,
	"refreshTokenExpiresAt" timestamp,
	"scope" text,
	"password" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"organizationId" text NOT NULL,
	"email" text NOT NULL,
	"role" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"inviterId" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "RateLimit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"lastRequest" bigint NOT NULL,
	CONSTRAINT "RateLimit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "Session" (
	"id" text PRIMARY KEY NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"token" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"ipAddress" text,
	"userAgent" text,
	"userId" text NOT NULL,
	"activeOrganizationId" text,
	CONSTRAINT "Session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "Verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_organizationId_Organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_inviterId_User_id_fk" FOREIGN KEY ("inviterId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "idx_account_user_id" ON "Account" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "idx_account_provider" ON "Account" USING btree ("providerId","accountId");--> statement-breakpoint
CREATE INDEX "idx_invitation_organization_id" ON "Invitation" USING btree ("organizationId");--> statement-breakpoint
CREATE INDEX "idx_invitation_email" ON "Invitation" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_session_user_id" ON "Session" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "idx_verification_identifier" ON "Verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "idx_organization_member_user_id" ON "OrganizationMember" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "idx_organization_member_organization_id" ON "OrganizationMember" USING btree ("organizationId");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_organization_member_user_org" ON "OrganizationMember" USING btree ("userId","organizationId");
