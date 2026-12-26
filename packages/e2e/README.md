# @convoform/e2e

Playwright end-to-end tests for the web app. Playwright starts the web app itself (`bun run --filter web dev:turbo`) with `E2E_MOCK_LLM=1`, so conversations use the mock model in `packages/ai/src/e2eMockLanguageModel.ts` instead of a real one. Locally it reuses a server already running on port 3000, and reads env from the root `.env`.

## Projects

| Project | Specs | Auth |
|---|---|---|
| `setup` | `*.setup.ts` | Signs in the test user with Better Auth test utils and saves `playwright/.auth/user.json` |
| `chromium` | every other `*.spec.ts` | Signed in (depends on `setup`) |
| `landing-smoke` | `*.smoke.spec.ts` | Signed out, no `setup` dependency |

## Auth

The app uses better-auth with email magic links (and optional Google OAuth).

- `src/utils/auth.ts` signs the shared test user in with Better Auth's [Test Utils plugin](https://better-auth.com/docs/plugins/test-utils): it creates the user and their personal organization on first use, then adds the session cookie to the Playwright context. No magic link is requested and the `Verification` table is not read.
- The test-only auth instance lives in `packages/api/src/auth.test-utils.ts`. It reuses the production auth options and appends `testUtils()`. The web app and channels server never import it.
- `onboarding.spec.ts` and `mobile-handoff.spec.ts` still use the real magic link (`signInWithMagicLink`), so sign-up and the email flow stay covered. Playwright starts the web app with `E2E_MOCK_EMAIL=1`, so no real email is sent, and `E2E_DISABLE_AUTH_RATE_LIMIT=1`, because the suite signs in more users than the production magic-link limit allows in one minute.
- The setup project reuses `e2e_test_user_v1@example.com`; onboarding tests create a unique user and delete it afterwards.
- Set `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `DATABASE_URL` in the root `.env`. No external auth keys are needed.

## Local database

Test without touching a hosted database. With Docker running, from the repo root:

```bash
bun run db:local                     # start Postgres, migrate, sign in the test user, seed the `demo` form
bun run dev:local                    # run the app against it
bun run with:local-db bun run e2e    # or run the e2e suite against it
```

`with:local-db` sets `DATABASE_URL` for one command and leaves `.env` alone, so prefix any other command that should use the local database. Every other setting still comes from `.env`, including email, storage and analytics keys.

Stop a server already running on port 3000 before switching databases: a session only works against the database it was created in.

`bun run db:local` is safe to run again, for example to apply new migrations. `bun run db:local:stop` stops Postgres and keeps the data; `bun run db:local:reset` deletes the data and starts over.

Postgres runs from `docker-compose.local-db.yml` on `localhost:54329`. Local databases use the `node-postgres` driver instead of the Neon one (`packages/db/src/db.ts`), so check changes to connection handling against a Neon branch too.

## Sign in as the test user locally

```bash
bun run --filter @convoform/e2e dev:login
```

The command writes `packages/e2e/playwright/.auth/user.json` for `e2e_test_user_v1@example.com` against the local app and prints the path. Load it as Playwright `storageState` (the `chromium` project already does) to open `/dashboard` signed in without a magic link:

```ts
const context = await browser.newContext({
  baseURL: "http://localhost:3000",
  storageState: "packages/e2e/playwright/.auth/user.json",
});
```

Pass `--fresh` to use a new throwaway user instead.

It refuses to run when `NODE_ENV` or `VERCEL_ENV` is `production`, and when `DATABASE_URL` or `NEXT_PUBLIC_APP_URL` does not look local or like a dev branch. Point it at a development database, never production. `bun run db:local` runs it against the local database for you.

## Commands

```bash
bun run --filter @convoform/e2e e2e        # everything
bun run --filter @convoform/e2e e2e:smoke  # landing smoke test only
bun run --filter @convoform/e2e dev:login  # write playwright/.auth/user.json
```

## Landing smoke test

`src/tests/landing.smoke.spec.ts` protects the marketing landing page during the redesign:

- `/` returns 200 and the hero `h1` is visible.
- **Sign in** in the header reaches the sign-in page.
- The live demo renders and accepts one message (mocked LLM).

The database must contain a **published form with id `demo`** (the landing demo form). Each run adds one demo conversation, so point it at a development database or branch, never production. Run it locally with root `.env` (`DATABASE_URL`, `BETTER_AUTH_SECRET`).

## Public pages smoke test

`src/tests/publicPages.smoke.spec.ts` covers the signed-out marketing pages:

- Every page in `PUBLIC_PAGES` (features, pricing, open source, use cases, comparison, articles, changelog and legal) loads, shows its `h1` and is in the sitemap where it belongs. Add new public pages to that list.
- The header's **Features** menu opens, links to each feature page and closes with Escape.
- `/llms.txt` returns the public page and documentation links.
- Homepage ships `SoftwareApplication` and `FAQPage` JSON-LD; both use-case pages ship `FAQPage` JSON-LD that matches their rendered FAQs.
- `/view/demo` uses the published demo form name in its title instead of the generic "Submit Form".
- An unpublished form's `/view/[formId]` page serves the generic "Submit Form" title and keeps the form name and overview out of the head. This test creates a temporary unpublished form through the authenticated API, so it runs when the `setup` project has written `playwright/.auth/user.json` and skips otherwise.
- **Use cases** is linked from the header and footer, and the study-abroad CTA points at register.
- **Articles** is linked from the footer; the index lists both articles, each article cross-links its use case, and the job-application page links to the screening article.
- Changelog release anchors deep-link, expand older releases, and the page HTML stays under 100 KB.
- Privacy's table of contents tracks the scroll position.
- A public 404 URL renders the marketing shell.
- The landing page and the study-abroad page are readable without JavaScript.
- None of the pages scroll horizontally at 360px.

## Landing scenes smoke test

`src/tests/landing.scenes.smoke.spec.ts` checks that the hero animation can be paused and resumed from the keyboard, that picking an option stops the rotating scenes, that the sample editor updates its preview, and that every scene shows its final frame with `?static=1`, with reduced motion and without JavaScript.

The three smoke specs run in the `landing-smoke` project (signed out, no `setup` dependency).
