# Release media

Release videos are kept out of the repo, because every version of a large file
stays in the Git history. They are in the public Cloudflare R2 bucket
`convoform-media`, served from `https://media.convoform.com`. Never put anything
private in this bucket: uploads from respondents belong in the app's own buckets.

The poster, captions and screenshots are small, so they stay in the repo:

- posters and screenshots: `apps/web/public/images/changelog/`
- captions: `apps/web/public/videos/changelog/`

## Add a video

1. Upload it under the release version:

   ```bash
   wrangler r2 object put convoform-media/changelog/v0-22-0.mp4 --remote \
     --file release.mp4 --content-type video/mp4 \
     --cache-control "public, max-age=31536000, immutable"
   ```

2. Use the address in the release notes:

   ```mdx
   <ReleaseVideo
     src="https://media.convoform.com/changelog/v0-22-0.mp4"
     poster="/images/changelog/v0-22-0-poster.webp"
     captions="/videos/changelog/v0-22-0.vtt"
     label="What the video shows."
   />
   ```

Browsers cache a video for a year, so never replace one that is live. Upload the
new cut under a new name, such as `v0-22-0-b.mp4`. Don't delete old videos,
because old release notes still link to them.
