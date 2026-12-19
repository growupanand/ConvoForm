import { cn } from "@/lib/utils";

type Props = {
  text: string;
  className?: string;
};

/** transitions.dev "shimmer text" recipe (`.t-shimmer` in transitions.css). */
export function ShimmerText({ text, className }: Props) {
  return (
    <span className={cn("t-shimmer", className)} data-text={text}>
      {text}
    </span>
  );
}
