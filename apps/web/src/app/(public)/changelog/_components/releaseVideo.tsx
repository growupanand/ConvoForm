type ReleaseVideoProps = {
  src: string;
  poster: string;
  /** Says what the video shows, for people who can't see it. */
  label: string;
};

// Release videos are silent and carry their words on screen. Nothing but the
// poster is downloaded until someone presses play, so the page stays light.
export function ReleaseVideo({ src, poster, label }: ReleaseVideoProps) {
  return (
    <video
      src={src}
      poster={poster}
      width={1920}
      height={1080}
      controls
      muted
      playsInline
      preload="none"
      aria-label={label}
    />
  );
}
