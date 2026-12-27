type ReleaseVideoProps = {
  /** On media.convoform.com, not in the repo. See `docs/ops/release-media.md`. */
  src: string;
  poster: string;
  /** WebVTT file with the narration, for people who can't hear it. */
  captions: string;
  /** Says what the video shows, for people who can't see it. */
  label: string;
};

// Release videos have narration and music, so they need a captions file.
// Only the poster and the captions are downloaded until someone presses play, so
// the page stays light and silent.
export function ReleaseVideo({
  src,
  poster,
  captions,
  label,
}: ReleaseVideoProps) {
  return (
    <video
      src={src}
      poster={poster}
      width={1920}
      height={1080}
      controls
      playsInline
      preload="none"
      aria-label={label}
    >
      <track
        default
        kind="captions"
        src={captions}
        srcLang="en"
        label="English"
      />
    </video>
  );
}
