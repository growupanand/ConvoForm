import { registerPath } from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";
import { ArrowRight, ArrowUpRight, Check, Minus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Building blocks for the public site. The system is documented in DESIGN.md:
 * the form speaks in blue, the person answers in marigold.
 */

type Tone = "paper" | "sky" | "blue" | "night" | "answer";

const toneClass: Record<Tone, string> = {
  paper: "bg-marketing-paper text-marketing-ink",
  sky: "bg-marketing-sky text-marketing-ink",
  blue: "bg-marketing-blue-600 text-white",
  night: "bg-marketing-night text-white",
  answer: "bg-marketing-answer text-marketing-ink",
};

const isDark = (tone: Tone) => tone === "blue" || tone === "night";

export function Container({
  children,
  className,
}: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("mx-auto w-full max-w-[1240px] px-5 sm:px-8", className)}
    >
      {children}
    </div>
  );
}

export function Section({
  tone = "paper",
  id,
  labelledBy,
  className,
  containerClassName,
  children,
}: {
  tone?: Tone;
  id?: string;
  labelledBy?: string;
  className?: string;
  containerClassName?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      data-tone={isDark(tone) ? "dark" : "light"}
      className={cn(
        "scroll-mt-16 py-16 sm:py-20 lg:py-28",
        toneClass[tone],
        className,
      )}
    >
      <Container className={containerClassName}>{children}</Container>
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
        "font-display text-[clamp(2.75rem,6.4vw,5rem)] font-bold leading-[0.95] tracking-[-0.025em]",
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
        "font-display text-[clamp(2.125rem,4.4vw,3.5rem)] font-bold leading-none tracking-[-0.022em]",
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
        "max-w-[60ch] font-body text-[1.0625rem] leading-[1.6] text-marketing-muted sm:text-lg",
        className,
      )}
    >
      {children}
    </p>
  );
}

const buttonBase =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-body text-base font-semibold leading-none transition-colors duration-150";

const buttonVariants = {
  /** The visitor's reply, so it wears the answer colour on dark grounds. */
  answer:
    "bg-marketing-answer text-marketing-ink hover:bg-marketing-answer-hover",
  primary: "bg-marketing-blue-600 text-white hover:bg-marketing-blue-700",
  ink: "bg-marketing-ink text-white hover:bg-[#1b2a57]",
  outline:
    "border border-marketing-hair bg-marketing-paper text-marketing-ink hover:border-marketing-blue-600 hover:text-marketing-blue-700",
  outlineDark:
    "border border-white/45 text-white hover:border-white hover:bg-white/10",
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
        "group inline-flex min-h-8 items-center gap-1.5 rounded-sm font-body text-base font-semibold text-marketing-blue-700 underline decoration-marketing-blue-200 decoration-2 underline-offset-[5px] transition-colors duration-150 hover:decoration-marketing-blue-600",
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
        "w-fit max-w-[88%] rounded-[1.375rem] px-4 py-3 font-body text-[0.9375rem] leading-[1.4] sm:px-5 sm:text-base",
        voice === "person"
          ? "ml-auto rounded-br-md bg-marketing-answer text-marketing-ink"
          : "rounded-bl-md text-marketing-ink",
        voice === "form" &&
          (onDark
            ? "bg-white"
            : followUp
              ? "bg-marketing-blue-100"
              : "bg-marketing-sky"),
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
        "rounded-2xl bg-marketing-paper p-5 text-marketing-ink sm:p-7",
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
  editor: { width: 2160, height: 1350 },
  "editor-design": { width: 632, height: 1016 },
  "response-detail": { width: 1700, height: 1939 },
  analytics: { width: 1800, height: 1232 },
  "responses-table": { width: 2000, height: 1030 },
  languages: { width: 1700, height: 1271 },
  "bulk-links": { width: 1700, height: 1351 },
  "webhook-log": { width: 1500, height: 832 },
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
          "overflow-hidden rounded-2xl border bg-[#f5f5f5]",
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

export type PhoneScreen =
  | "budget"
  | "space"
  | "date"
  | "rating"
  | "video"
  | "refs"
  | "file"
  | "num"
  | "hi"
  | "hiq";

export function Phone({
  screen,
  alt,
  className,
  sizes = "280px",
}: { screen: PhoneScreen; alt: string; className?: string; sizes?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[2rem] border-[7px] border-marketing-ink bg-marketing-ink",
        className,
      )}
    >
      <Image
        src={`/images/product/phone-${screen}.webp`}
        alt={alt}
        width={780}
        height={1520}
        sizes={sizes}
        className="h-auto w-full rounded-[1.5rem]"
      />
    </div>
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
                ? "text-marketing-answer"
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
          className="grid gap-x-8 gap-y-1 border-b border-marketing-hair py-5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]"
        >
          <dt className="font-display text-xl font-semibold leading-tight">
            {item.term}
          </dt>
          <dd className="max-w-[62ch] font-body leading-[1.6] text-marketing-muted">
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
