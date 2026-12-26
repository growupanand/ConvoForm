import { registerPath } from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";
import { ArrowRight, ArrowUpRight, Check, Minus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Building blocks for the public site. The system is documented in DESIGN.md:
 * a neutral page with hairline dividers, and one accent that marks an answer.
 */

export type Tone = "paper" | "mist" | "night";

const toneClass: Record<Tone, string> = {
  paper: "bg-marketing-paper text-marketing-ink",
  mist: "bg-marketing-mist text-marketing-ink",
  night: "bg-marketing-night text-white",
};

const lineClass = (tone: Tone) =>
  tone === "night" ? "border-white/10" : "border-marketing-hair";

/** The page column. `rails` draws the vertical hairlines beside it. */
export function Container({
  children,
  className,
  rails = false,
}: { children: ReactNode; className?: string; rails?: boolean }) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[1240px] px-5 sm:px-8 lg:px-12",
        rails && "border-marketing-hair xl:border-x",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A full-width band. A hairline runs edge to edge above it, and the page
 * rails continue through it.
 */
export function Section({
  tone = "paper",
  id,
  labelledBy,
  className,
  containerClassName,
  defer = false,
  children,
}: {
  tone?: Tone;
  id?: string;
  labelledBy?: string;
  className?: string;
  containerClassName?: string;
  /**
   * Lets the browser skip layout, and the fonts it needs, until the section is
   * near the screen. Use it below the first screen of a long page.
   */
  defer?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      data-tone={tone === "night" ? "dark" : "light"}
      className={cn(
        "scroll-mt-16 border-t",
        defer &&
          "[contain-intrinsic-size:auto_56rem] [content-visibility:auto]",
        lineClass(tone),
        toneClass[tone],
        className,
      )}
    >
      <Container
        rails
        className={cn(
          "py-16 sm:py-20 lg:py-24",
          lineClass(tone),
          containerClassName,
        )}
      >
        {children}
      </Container>
    </section>
  );
}

export function PageTitle({
  children,
  className,
}: { children: ReactNode; className?: string }) {
  return (
    <h1
      className={cn(
        "font-display text-[clamp(2.375rem,4.8vw,3.75rem)] font-semibold leading-[1.04] tracking-[-0.04em]",
        className,
      )}
    >
      {children}
    </h1>
  );
}

export function SectionTitle({
  id,
  children,
  className,
}: { id?: string; children: ReactNode; className?: string }) {
  return (
    <h2
      id={id}
      className={cn(
        "font-display text-[clamp(1.75rem,3.1vw,2.625rem)] font-semibold leading-[1.1] tracking-[-0.035em]",
        className,
      )}
    >
      {children}
    </h2>
  );
}

export function Lead({
  children,
  className,
}: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "max-w-[60ch] font-body text-base leading-[1.6] text-marketing-muted sm:text-[1.0625rem]",
        className,
      )}
    >
      {children}
    </p>
  );
}

const buttonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 font-body text-[0.9375rem] font-medium leading-none transition-colors duration-150";

const buttonVariants = {
  primary: "bg-marketing-ink text-white hover:bg-[#2a2f3a]",
  outline:
    "border border-marketing-hair bg-marketing-paper text-marketing-ink hover:border-marketing-slate",
  /** The same two on a night band. */
  light: "bg-white text-marketing-ink hover:bg-[#dfe3ea]",
  outlineDark:
    "border border-white/25 text-white hover:border-white/60 hover:bg-white/5",
} as const;

export function ButtonLink({
  href,
  variant = "primary",
  external = false,
  className,
  children,
}: {
  href: string;
  variant?: keyof typeof buttonVariants;
  external?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const classes = cn(buttonBase, buttonVariants[variant], className);

  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={classes}
      >
        {children}
        <ArrowUpRight className="size-4" aria-hidden="true" />
      </a>
    );
  }

  return (
    <Link
      href={href}
      prefetch={href.startsWith("/auth") ? false : undefined}
      className={classes}
    >
      {children}
    </Link>
  );
}

/** Sign-up button. The label changes per page; the destination never does. */
export function RegisterButton({
  children = "Create a free form",
  variant = "primary",
}: { children?: ReactNode; variant?: keyof typeof buttonVariants }) {
  return (
    <ButtonLink href={registerPath} variant={variant}>
      {children}
    </ButtonLink>
  );
}

export function ArrowLink({
  href,
  children,
  className,
}: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex min-h-8 items-center gap-1.5 rounded-sm font-body text-[0.9375rem] font-medium text-marketing-blue-700 underline decoration-marketing-blue-200 underline-offset-[5px] transition-colors duration-150 hover:decoration-marketing-blue-600",
        className,
      )}
    >
      {children}
      <ArrowRight
        className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
        aria-hidden="true"
      />
    </Link>
  );
}

export const inlineLinkClass =
  "rounded-sm font-medium text-marketing-blue-700 underline decoration-marketing-blue-300 underline-offset-4 transition-colors duration-150 hover:decoration-marketing-blue-600";

export function ExternalLink({
  href,
  children,
  className,
}: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={cn(inlineLinkClass, className)}
    >
      {children}
    </a>
  );
}

export function Breadcrumb({
  items,
  className,
}: {
  items: ReadonlyArray<{ label: string; href?: string }>;
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={cn("font-body text-sm", className)}>
      <ol className="flex flex-wrap items-center gap-x-2">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-x-2">
            {index > 0 ? (
              <span aria-hidden="true" className="opacity-60">
                /
              </span>
            ) : null}
            {item.href ? (
              <Link
                href={item.href}
                className="inline-flex min-h-8 items-center rounded-sm underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-current"
              >
                {item.label}
              </Link>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** One message. Form messages sit left; the person's answer sits right. */
export function Bubble({
  voice,
  onDark = false,
  followUp = false,
  className,
  children,
}: {
  voice: "form" | "person";
  onDark?: boolean;
  followUp?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "w-fit max-w-[88%] rounded-2xl px-4 py-2.5 font-body text-[0.9375rem] leading-[1.45]",
        voice === "person"
          ? "ml-auto rounded-br-[5px] bg-marketing-answer text-white"
          : "rounded-bl-[5px] text-marketing-ink",
        voice === "form" &&
          (onDark
            ? "bg-white"
            : followUp
              ? "bg-marketing-answer-soft shadow-[inset_0_0_0_1px_var(--color-marketing-blue-200)]"
              : "bg-[#f0f2f5]"),
        className,
      )}
    >
      {children}
    </div>
  );
}

export type ExchangeMessage = {
  from: "form" | "person" | "follow-up";
  text: string;
};

/** A short transcript and the value it saved. Plain HTML, no motion. */
export function Exchange({
  messages,
  field,
  saved,
  className,
}: {
  messages: ReadonlyArray<ExchangeMessage>;
  field: string;
  saved: string;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "rounded-xl border border-marketing-hair bg-marketing-paper p-5 text-marketing-ink sm:p-7",
        className,
      )}
    >
      <div className="grid gap-3">
        {messages.map((message) => (
          <Bubble
            key={message.text}
            voice={message.from === "person" ? "person" : "form"}
            followUp={message.from === "follow-up"}
          >
            {message.text}
          </Bubble>
        ))}
      </div>
      <SavedValue field={field} value={saved} className="mt-6" />
      <figcaption className="mt-3 text-sm text-marketing-text">
        Illustrative data
      </figcaption>
    </figure>
  );
}

export function SavedValue({
  field,
  value,
  className,
}: { field: string; value: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-marketing-hair pt-4 font-body",
        className,
      )}
    >
      <span className="text-sm text-marketing-text">{field}, saved as</span>
      <mark className="rounded-md bg-marketing-answer-soft px-2 py-0.5 font-semibold text-marketing-ink">
        {value}
      </mark>
    </div>
  );
}

const productImages = {
  analytics: { width: 1800, height: 1232 },
  languages: { width: 1700, height: 1271 },
  "bulk-links": { width: 1700, height: 1351 },
} as const;

/**
 * Screenshot of the real app with sample data. `crop` fixes the visible ratio
 * and keeps the top of the screen.
 */
export function ProductShot({
  name,
  alt,
  caption = "ConvoForm app, sample data",
  crop,
  priority = false,
  sizes = "(min-width: 1240px) 1180px, (min-width: 640px) 100vw, 150vw",
  onDark = false,
  zoomOnPhone = true,
  className,
}: {
  name: keyof typeof productImages;
  alt: string;
  caption?: string | null;
  crop?: string;
  priority?: boolean;
  sizes?: string;
  onDark?: boolean;
  zoomOnPhone?: boolean;
  className?: string;
}) {
  const { width, height } = productImages[name];

  return (
    <figure className={className}>
      <div
        className={cn(
          "overflow-hidden rounded-xl border bg-[#f5f5f5]",
          onDark ? "border-white/15" : "border-marketing-hair",
        )}
        style={crop ? { aspectRatio: crop } : undefined}
      >
        <Image
          src={`/images/product/${name}.webp`}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          preload={priority}
          fetchPriority={priority ? "high" : undefined}
          className={cn(
            "h-auto max-w-none",
            // Phones see the left part at a readable size, not a tiny whole.
            zoomOnPhone ? "w-[190%] sm:w-full" : "w-full",
          )}
        />
      </div>
      {caption ? (
        <figcaption
          className={cn(
            "mt-3 font-body text-sm",
            onDark ? "text-white/75" : "text-marketing-text",
          )}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

export function CheckList({
  items,
  kind = "yes",
  onDark = false,
  className,
}: {
  items: ReadonlyArray<ReactNode>;
  kind?: "yes" | "no";
  onDark?: boolean;
  className?: string;
}) {
  const Icon = kind === "yes" ? Check : Minus;

  return (
    <ul className={cn("grid gap-3 font-body leading-[1.55]", className)}>
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed copy that never reorders
        <li key={index} className="flex gap-3">
          <Icon
            aria-hidden="true"
            className={cn(
              "mt-1 size-4 shrink-0",
              onDark
                ? "text-marketing-blue-300"
                : kind === "yes"
                  ? "text-marketing-blue-600"
                  : "text-marketing-text",
            )}
            strokeWidth={2.5}
          />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Term-and-detail rows for dense facts. Reads as a spec sheet, not cards. */
export function SpecList({
  items,
  className,
}: {
  items: ReadonlyArray<{ term: string; detail: ReactNode }>;
  className?: string;
}) {
  return (
    <dl className={cn("border-t border-marketing-hair", className)}>
      {items.map((item) => (
        <div
          key={item.term}
          className="grid gap-x-8 gap-y-1 border-b border-marketing-hair py-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]"
        >
          <dt className="font-display text-base font-semibold leading-[1.6] tracking-[-0.01em]">
            {item.term}
          </dt>
          <dd className="max-w-[62ch] font-body text-[0.9375rem] leading-[1.65] text-marketing-muted">
            {item.detail}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Copy beside a visual. `flip` puts the visual first on wide screens. */
export function Split({
  title,
  id,
  children,
  visual,
  flip = false,
  wideVisual = false,
}: {
  title: ReactNode;
  id?: string;
  children: ReactNode;
  visual: ReactNode;
  flip?: boolean;
  wideVisual?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid items-center gap-10 lg:gap-16",
        wideVisual
          ? flip
            ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
            : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
          : "lg:grid-cols-2",
      )}
    >
      <div className={cn("min-w-0", flip && "lg:order-2")}>
        <SectionTitle id={id}>{title}</SectionTitle>
        <div className="mt-5 grid gap-5">{children}</div>
      </div>
      <div className="min-w-0">{visual}</div>
    </div>
  );
}
