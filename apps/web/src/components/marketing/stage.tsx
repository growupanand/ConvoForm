import { cn } from "@/lib/utils";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import "./scenes.css";

/**
 * A fixed-size drawing that scales with its column. Pieces are placed in stage
 * pixels and travel between boxes, so one element can be a form field in one
 * state and a spreadsheet cell in the next.
 */

/** x, y, width, height and an optional corner radius. */
export type Box = readonly [number, number, number, number, number?];

/** Stage pixels, for font sizes and padding inside a stage. */
export const u = (n: number) => `calc(${n} * var(--u))`;

export function Stage({
  size,
  compact,
  still = false,
  className,
  children,
  ...rest
}: {
  size: readonly [number, number];
  /** Another drawing size for narrow columns; pieces then use `compact`. */
  compact?: readonly [number, number];
  /** Turns off travel for one frame, to jump back to the start. */
  still?: boolean;
  children: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  const [width, height] = size;
  const [compactWidth, compactHeight] = compact ?? size;

  return (
    <div className={cn("mk-stage", className)} {...rest}>
      <div
        className="mk-stage__in"
        data-still={still || undefined}
        style={
          {
            "--w": width,
            "--h": height,
            "--cw": compactWidth,
            "--ch": compactHeight,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </div>
  );
}

export function Piece({
  box,
  compact,
  shown = true,
  delay = 0,
  turn = 0,
  className,
  style,
  children,
}: {
  box: Box;
  compact?: Box;
  shown?: boolean;
  delay?: number;
  turn?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const [x, y, w, h, r = 0] = box;
  const [cx, cy, cw, ch, cr = 0] = compact ?? box;

  return (
    <div
      className={cn("mk-piece", className)}
      data-shown={shown}
      style={
        {
          "--x": x,
          "--y": y,
          "--bw": w,
          "--bh": h,
          "--r": r,
          "--cx": cx,
          "--cy": cy,
          "--cbw": cw,
          "--cbh": ch,
          "--cr": cr,
          "--turn": `${turn}deg`,
          transitionDelay: `${delay}ms`,
          ...style,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

/** Content that fades with the state it belongs to. */
export function Layer({
  on,
  className,
  style,
  children,
}: {
  on: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className={cn("mk-layer", className)} data-on={on} style={style}>
      {children}
    </div>
  );
}
