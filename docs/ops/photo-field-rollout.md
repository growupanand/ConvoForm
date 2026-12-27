# Photo field rollout checklist

The code for the Photo field is additive, but these steps are owned by whoever
operates the Cloudflare, PostHog and deployment accounts. Do them in order.

## 1. Database

No migration is required. Photo rows reuse `FileUpload.expiresAt` (already
nullable) and `FileUpload.thumbnailPath`, and are identified by
`storedPath LIKE 'photos/%'` rather than by MIME type. The migration from the
video rollout only needs to be applied if it was not already.

## 2. R2 bucket CORS

The browser uploads photos directly to R2 with a presigned PUT and views them
with a presigned GET. The existing video CORS rules already allow `PUT`, `GET`
and `HEAD` with `content-type`, so no new rule is needed if the video rollout
was completed. Verify the preflight on every bucket used by the app:

```bash
curl -i -X OPTIONS \
  "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com/$R2_BUCKET_NAME/test" \
  -H "Origin: http://localhost:3000" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type"
# Expect: 204 with Access-Control-Allow-Origin and Access-Control-Allow-Methods
```

The checked-in rules are `docs/ops/r2-cors.dev.json` and
`docs/ops/r2-cors.prod.json`.

## 3. R2 lifecycle rule

Delete incomplete photo uploads after one day:

- prefix: `photo-pending/`
- action: delete object after 1 day
- also abort incomplete multipart uploads (harmless; v1 uses one PUT)

An uploaded but never-completed photo only exists under `photo-pending/`. There
is no cron in this repository, so R2 lifecycle is the cleanup mechanism.

A completed upload that is never submitted as an answer gets a 24-hour
`FileUpload.expiresAt` value. `validatePhotoAnswer` clears it once the answer is
saved, so answered photos remain permanent. No job deletes expired files during
the beta, so an abandoned row and its R2 objects stay until the form is deleted.
Do not add an age-based lifecycle rule on `photos/`: it would delete answers.
Deleting a form already removes its files and thumbnails.

## 4. R2 credentials and quota

Reuse the existing `R2_*` credentials. Confirm the token has Object Read &
Write on the bucket. Photo storage is capped at 1 GB per organization, all-time,
and is excluded from the document quota, document bandwidth and the
one-file-per-response cap. `usage.getUsgae` now returns a "Photo Storage" row.

## 5. Channels server app URL

The Telegram/WhatsApp photo message links to `{NEXT_PUBLIC_APP_URL}/view/{formId}`.
Confirm the channels-server deployment has `NEXT_PUBLIC_APP_URL` set. If it is
missing, the message falls back to the Vercel URL or `https://www.convoform.com`.

## 6. Permissions-Policy

Confirm `/view/*` does not ship `Permissions-Policy: camera=(), microphone=()`.
No such header was found in `apps/web/next.config.ts` or `apps/web/src/proxy.ts`.

## 7. Real-device matrix

Take, review, retake, upload and view in the dashboard on:

- iPhone Safari (including HEIC capture and upload)
- iPhone Chrome
- Android Chrome (Android 13 and 14/15 if possible)
- desktop Chrome
- desktop Safari
- desktop Firefox
- a link opened inside Instagram and WhatsApp in-app browsers

Also check HEIC on Chrome/Firefox: the original uploads and the owner sees a
download tile in responses. Add the results to the PR.

## 8. After rollout

Watch R2 storage in Cloudflare, spot-check one uploaded object's size and
content type, and confirm the dashboard shows "Photo Storage" usage.
