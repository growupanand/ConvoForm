type ReleaseVideoProps = {
  src: string;
  poster: string;
  /** WebVTT file that names the sounds, for people who can't hear them. */
  captions: string;
  /** Says what the video shows, for people who can't see it. */
  label: string;
};

// Release videos have sound effects but no speech, and carry their words on
// screen. Nothing but the poster is downloaded until someone presses play, so
// the page stays light.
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
      <track kind="captions" src={captions} srcLang="en" label="English" />
    </video>
  );
}
