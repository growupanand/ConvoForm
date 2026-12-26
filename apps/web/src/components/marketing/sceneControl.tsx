import { cn } from "@/lib/utils";
import { Pause, Play } from "lucide-react";

/** Every scene that moves by itself for over five seconds carries this. */
export function SceneControl({
  playing,
  onToggle,
  what = "animation",
  onDark = false,
  className,
}: {
  playing: boolean;
  onToggle: () => void;
  what?: string;
  onDark?: boolean;
  className?: string;
}) {
  const Icon = playing ? Pause : Play;
  const label = playing ? "Pause" : "Play";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`${label} ${what}`}
      className={cn(
        "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 font-body text-[0.8125rem] font-medium transition-colors duration-150",
        onDark
          ? "text-white/70 hover:text-white"
          : "text-marketing-text hover:text-marketing-ink",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}
