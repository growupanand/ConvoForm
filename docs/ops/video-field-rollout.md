# Video field rollout checklist

The code for the Video field is additive, but these steps are owned by whoever
operates the Cloudflare, PostHog and deployment accounts. Do them in order.

## 1. Apply the database migration

Migrations `0043_harsh_the_anarchist.sql` and
`0044_add_video_thumbnail.sql`:

- make `FileUpload.expiresAt` nullable (answered videos do not expire),
- add nullable `FileUpload.durationSeconds`, and
- add nullable `FileUpload.thumbnailPath` for the browser-generated poster.

They are additive, so they are safe to apply before deploying the code.

```bash
bun run --filter @convoform/db drizzle:apply-migration
```

## 2. R2 bucket CORS

The browser uploads directly to R2 with a presigned PUT and plays videos with a
presigned GET. Configure CORS on every bucket used by the app.

For the **dev bucket**, use the checked-in rule that allows localhost and
Vercel previews:

```bash
# R2_TOKEN_VALUE must be a Cloudflare API token with R2 write access.
# R2_BUCKET_NAME must be the dev bucket here.
curl -X PUT \
  -H "Authorization: Bearer $R2_TOKEN_VALUE" \
  -H "Content-Type: application/json" \
  --data @docs/ops/r2-cors.dev.json \
  "https://api.cloudflare.com/client/v4/accounts/$R2_ACCOUNT_ID/r2/buckets/$R2_BUCKET_NAME/cors"

# Or with Wrangler:
wrangler r2 bucket cors set "$R2_BUCKET_NAME" --file docs/ops/r2-cors.dev.json
```

Verify the preflight:

```bash
curl -i -X OPTIONS \
  "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com/$R2_BUCKET_NAME/test" \
  -H "Origin: http://localhost:3000" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type"
# Expect: 204 with Access-Control-Allow-Origin and Access-Control-Allow-Methods
```

A `403` without `Access-Control-Allow-Origin` means the bucket has no matching
CORS rule. The checked-in rules allow localhost and Vercel previews on the dev
bucket, and `www`, the apex domain and `staging.convoform.com` on production.

For the **production bucket**, use the production-only rule and point
`R2_BUCKET_NAME` at the production bucket:

```bash
# R2_BUCKET_NAME must be the production bucket here.
curl -X PUT \
  -H "Authorization: Bearer $R2_TOKEN_VALUE" \
  -H "Content-Type: application/json" \
  --data @docs/ops/r2-cors.prod.json \
  "https://api.cloudflare.com/client/v4/accounts/$R2_ACCOUNT_ID/r2/buckets/$R2_BUCKET_NAME/cors"

# Or with Wrangler:
wrangler r2 bucket cors set "$R2_BUCKET_NAME" --file docs/ops/r2-cors.prod.json
```

Use a separate dev/preview bucket with `r2-cors.dev.json`, and point preview
`R2_*` env vars at it. Verify whether the browser also needs `content-length`
or `x-amz-*` in `allowed.headers` for the presigned PUT; browsers set
`Content-Length` themselves.

## 3. R2 lifecycle rule

Delete incomplete uploads after one day:

- prefix: `video-pending/`
- action: delete object after 1 day
- also abort incomplete multipart uploads (harmless; v1 uses one PUT)

An uploaded but never-completed video only exists under `video-pending/`. There
is no cron in this repository, so R2 lifecycle is the cleanup mechanism.

A completed upload that is never submitted as an answer gets a 24-hour
`FileUpload.expiresAt` value. `validateVideoAnswer` clears it once the answer is
saved, so answered videos remain permanent. No job deletes expired files during
the beta, so an abandoned row and its R2 objects stay until the form is deleted.
Do not add an age-based lifecycle rule on `videos/`: it would delete answers.

## 4. R2 credentials

Reuse the existing `R2_*` credentials. Confirm the token has Object Read &
Write on the bucket. CORS and lifecycle are set in the Cloudflare dashboard,
not by the app.

## 5. Channels server app URL

The Telegram/WhatsApp video message links to `{NEXT_PUBLIC_APP_URL}/view/{formId}`.
Confirm the channels-server deployment has `NEXT_PUBLIC_APP_URL` set. If it is
missing, the message falls back to the Vercel URL or `https://www.convoform.com`.

## 6. Permissions-Policy

Confirm `/view/*` does not ship `Permissions-Policy: camera=(), microphone=()`.
No such header was found in `apps/web/next.config.ts` or `apps/web/src/proxy.ts`.

## 7. Real-device matrix

Record, preview, retake, upload and view in the dashboard on:

- iPhone Safari
- iPhone Chrome
- Android Chrome (Android 13 and 14/15 if possible)
- desktop Chrome
- desktop Safari
- desktop Firefox
- a link opened inside Instagram and WhatsApp in-app browsers

Add the results to the PR.

## 8. After rollout

Watch R2 storage in Cloudflare and spot-check one uploaded object's size and
content type.
