---
name: ConvoForm
description: Forms that talk back. Marketing site design system (landing and public pages).
colors:
  paper: "#ffffff"
  sky: "#eaf1ff"
  night: "#0b1533"
  ink: "#0b1533"
  muted: "#44506c"
  text: "#5a6580"
  hair: "#ccd6e8"
  hair-soft: "#e2e9f5"
  blue-100: "#dbeafe"
  blue-600: "#2563eb"
  blue-700: "#1d4ed8"
  answer: "#ffc53d"
  answer-hover: "#ffd366"
  answer-soft: "#fff1cc"
typography:
  display:
    fontFamily: "Anek Latin, system-ui, sans-serif"
    fontSize: "clamp(3.25rem, 8vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.9
    letterSpacing: "-0.025em"
  page-title:
    fontFamily: "Anek Latin, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 6.4vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.025em"
  section-title:
    fontFamily: "Anek Latin, system-ui, sans-serif"
    fontSize: "clamp(2.125rem, 4.4vw, 3.5rem)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.022em"
  title:
    fontFamily: "Anek Latin, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
  lead:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  bubble: "1.375rem"
  panel: "1.5rem"
  pill: "999px"
components:
  button-primary:
    backgroundColor: "{colors.blue-600}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
  button-answer:
    backgroundColor: "{colors.answer}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  bubble-form:
    backgroundColor: "{colors.sky}"
    textColor: "{colors.ink}"
    rounded: "{rounded.bubble}"
  bubble-person:
    backgroundColor: "{colors.answer}"
    textColor: "{colors.ink}"
    rounded: "{rounded.bubble}"
---

# Design System: ConvoForm

Scope: the public marketing site, `apps/web/src/app/(public)/**`, `apps/web/src/components/marketing/**` and `apps/web/src/components/common/publicLayout/**`. The signed-in app is not covered. Product context lives in `PRODUCT.md`. The mockups in `docs/design/marketing/` show the previous site and are kept for history only.

> Before changing the logo, favicon, app icons, OG mark or social avatar, read `brand/README.md`.

## Overview

**Creative direction: "Two voices"**

A ConvoForm page is a conversation between a form and a person, and the colours say who is speaking. The form is blue. The person is marigold. An answer keeps its marigold as it travels: from the bubble, to the saved value, to the spreadsheet row. That one rule explains the product before anyone reads a sentence.

Pages are built from full-width bands of solid colour with large, compact headlines. There is little decoration, because the product's own conversations are the pictures.

- Mobile first. The usual visitor is on a phone and came from Instagram.
- Headlines are short and speak to one person. They never sit under a small label.
- Real screens from the app, with sample data, back up each claim.

## Colors

- **Form blue** (`blue-600`): the form's voice, primary buttons and links. As a full band it opens and closes pages. `blue-700` is for links and small text on white.
- **Answer marigold** (`answer`): what a person said, and the main button on blue and night bands. `answer-soft` marks a value that has been saved. Never use marigold for text on white.
- **Paper, sky, night**: the three quiet band colours. Alternate them so that neighbouring sections differ.
- **Ink, muted, text**: headings, body copy, captions. All pass 4.5:1 on paper and sky.
- **Hair, hair-soft**: dividers and outlines.

**The Two Voices Rule.** Blue belongs to the form and marigold to the person. Don't swap them, and don't add a third accent.

**The Small Text Rule.** On blue, text under 18px is solid white. White at 85% fails contrast there; on night it is fine.

## Typography

- **Anek Latin** (`font-display`), at 88% width, for headings and large values. It ships from this repo (`apps/web/src/app/fonts/`), includes ₹, and has sister scripts for Hindi and other Indian languages.
- **Geist** (`font-body`) for everything people read.
- **JetBrains Mono** only for real code, such as commands and payloads.
- **Bricolage Grotesque** (`font-wordmark`) only inside the logo.

`.public-site` switches `font-display` and `font-body` to these fonts, so the signed-in app keeps its own.

When a class name passes a new `text-[…]` size to `PageTitle` or `SectionTitle`, pass a `leading-[…]` too: class merging drops the default line height.

## Layout

- `Section` and `Container` in `components/marketing/ui.tsx` own the band colour, vertical space and gutters.
- Prefer unequal columns, lists with dividers and full-width pictures. Avoid rows of identical cards.
- Desktop screenshots zoom in on phones (`zoomOnPhone`) so their text stays readable.
- Nothing scrolls sideways at 360px. Wide tables stack or fit; only code and sample sheets scroll inside their own box, which takes keyboard focus.
- The live demo mounts at 1024px and wider. Below that, a button opens `/view/demo`.

## Shapes and depth

- A bubble is rounded with one tight corner on the speaker's side: bottom left for the form, bottom right for the person. Large closing questions and highlighted panels use the same shape.
- Buttons are pills, at least 44px tall.
- Surfaces are flat. The one shadow is under the hero's responses table, which overlaps two bands.

## Components

All in `apps/web/src/components/marketing/`:

| Component | Use |
|---|---|
| `PageHero` | Opening band: title, lead, actions, optional visual |
| `Bubble`, `Exchange`, `SavedValue` | Conversations and what they save |
| `ProductShot`, `Phone` | App screens with a "sample data" caption |
| `SpecList`, `CheckList`, `Split` | Facts, lists, text beside a visual |
| `UseCasePage`, `ArticlePage`, `LegalPage` | Page templates fed by a `content.ts` |
| `FaqSection` | Accordion plus matching structured data |
| `ClosingCta` | The last band: a question, answered by a button |
| `scenes/*` | Animated and interactive product scenes |

## Motion

Motion shows cause and effect: a question leads to an answer, and the answer lands in a row. Nothing moves for decoration.

- `useSequence` plays a scene once when it scrolls into view and stops on the finished frame. It never loops.
- The server renders the finished frame. That is also what people see with reduced motion, without JavaScript and with `?static=1`.
- A scene longer than five seconds needs a visible Pause / Play / Replay button. Only the hero is that long.
- The logo never animates.

## Copy

- Plain words, short sentences, no jargon. Say what happens, then stop.
- Every claim must be true in the product today. State the limits next to the feature.
- Shared limits come from `lib/marketingLimits.ts`; don't type the numbers again.
- Examples use Indian names, places and ₹, and carry "Illustrative data" or "sample data".

## Do's and Don'ts

- **Do** use `BrandLogo` for the logo, unchanged.
- **Do** add each new public page to `lib/marketingPaths.ts`, `app/sitemap.ts`, `proxy.ts`, `public/llms.txt` and `PUBLIC_PAGES` in the smoke test.
- **Don't** put a small label above a heading, or number sections that aren't steps.
- **Don't** use gradient text, dot grids, glows or glass effects.
- **Don't** invent customers, quotes, ratings, usage numbers or paid prices.
- **Don't** edit product screenshots to show something the app doesn't do.
