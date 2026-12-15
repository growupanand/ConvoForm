import { cn } from "../lib/utils";

export function MutedText({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("text-subtle-foreground text-sm", className)}>
      {children}
    </span>
  );
}
