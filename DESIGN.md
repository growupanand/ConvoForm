---
name: ConvoForm
description: Forms that talk back. Marketing site design system (landing and public pages).
colors:
  paper: "#ffffff"
  mist: "#f7f8fa"
  night: "#0b0d12"
  ink: "#0e1116"
  muted: "#4a505c"
  text: "#626977"
  hair: "#e1e4ea"
  hair-soft: "#eceef2"
  blue-600: "#2563eb"
  blue-700: "#1d4ed8"
  answer-soft: "#edf3ff"
typography:
  display:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 5.8vw, 4.75rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.04em"
  page-title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "clamp(2.375rem, 4.8vw, 3.75rem)"
    fontWeight: 600
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  section-title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 3.1vw, 2.625rem)"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  lead:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  button: "0.5rem"
  bubble: "0.75rem"
  panel: "0.75rem"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.button}"
  button-light:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
  bubble-form:
    backgroundColor: "{colors.hair-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.bubble}"
  bubble-person:
    backgroundColor: "{colors.blue-600}"
    textColor: "{colors.paper}"
    rounded: "{rounded.bubble}"
---

# Design System: ConvoForm

Scope: the public marketing site, `apps/web/src/app/(public)/**`, `apps/web/src/components/marketing/**` and `apps/web/src/components/common/publicLayout/**`. The signed-in app is not covered. Product context lives in `PRODUCT.md`. The mockups in `docs/design/marketing/` show the previous site and are kept for history only.

> Before changing the logo, favicon, app icons, OG mark or social avatar, read `brand/README.md`.

## Overview

**Creative direction: "One accent, for the answer"**

The page is neutral: white, light grey and near-black bands, thin lines, one typeface. Blue is the only accent, and it marks an answer, like the lower bar of the logo. You can follow it from the chat bubble, to the saved value, to the spreadsheet row.

The pictures are working copies of the product. A visitor can type in the editor, scroll a response and switch where the answers go.

- Mobile first. The usual visitor is on a phone and came from Instagram.
- It has to look safe to a company that will put its name on the form: calm, precise, nothing playful for its own sake.
- Headlines are short and speak to one person. They never sit under a small label.

## Colors

- **Paper, mist, night**: the three band colours. Neighbouring sections differ. Use night for one product section and the last band.
- **Ink**: headings and the main button on light bands. On night the main button is white.
- **Muted, text**: body copy and captions. Both pass 4.5:1 on paper and mist.
- **Answer blue** (`blue-600`): what a person said, the option that is picked, ticks and the active outline. `blue-700` is for links.
- **Answer soft** (`answer-soft`): the background of a value that has been saved.
- **Hair, hair-soft**: section lines, and lines inside a list.

**The One Accent Rule.** Don't add a second accent. Theme colours inside the sample editor are the exception, because they are what the visitor is choosing.

## Typography

- **Geist** for headings (`font-display`, 600, tight tracking) and text (`font-body`).
- **Noto Sans Devanagari** for Hindi.
- **JetBrains Mono** only for real code, such as commands and payloads.
- **Bricolage Grotesque** (`font-wordmark`) only inside the logo.

When a class name passes a new `text-[…]` size to `PageTitle` or `SectionTitle`, pass a `leading-[…]` too: class merging drops the default line height.

## Layout

- `Section` and `Container` in `components/marketing/ui.tsx` own the band colour, vertical space, gutters and lines. Override padding with `containerClassName`.
- Every section starts with a hairline across the full window. From 1280px, two vertical lines mark the page column.
- `SectionIntro` puts the heading on the left and one short paragraph on the right.
- Nothing scrolls sideways at 360px. Wide tables scroll inside their own box, which takes keyboard focus.
- The live demo mounts at 1024px and wider. Below that, a button opens `/view/demo`.

## Shapes and depth

- Buttons, panels and bubbles have small corners. Only status labels and phones are rounder.
- Buttons are at least 44px tall.
- Surfaces are flat. A drawn app window may have one soft shadow beneath it.

## Components

All in `apps/web/src/components/marketing/`, except the companion:

| Component | Use |
|---|---|
| `PageHero`, `SectionIntro` | Opening band; heading of a section |
| `scenes/heroStage` | An ordinary form turns into a conversation |
| `scenes/howItWorks` | Three columns with options: source, place, destination |
| `scenes/draftScene`, `scenes/destinationsScene` | Examples and previews that rotate until one is picked |
| `scenes/editorMock`, `scenes/responseMock` | Copies of the editor and a response that people can use |
| `scenes/globe` | Dotted globe that turns to a country |
| `scenes/finale` | The visit, written up as a finished response |
| `Stage`, `Piece` in `stage.tsx` | Drawings that scale with their column and morph between layouts |
| `Phone`, `sampleTables`, `ProductShot` | Answer types, tables and the few remaining screenshots |
| `Bubble`, `Exchange`, `SavedValue` | Conversations and what they save |
| `UseCasePage`, `ArticlePage`, `LegalPage` | Page templates fed by a `content.ts` |
| `common/companion` | Pip, the character. Rules are in `brand/README.md` |

## Motion

Motion shows cause and effect: a form becomes a question, a question leads to an answer, and the answer lands in a row. Options morph into each other so people see that it is the same data.

- `useSequence` steps through a scene and `useRotation` walks through options. Both stop when they leave the screen.
- A scene that loops or rotates needs a visible `SceneControl` button. Picking an option ends the rotation; hovering or focusing holds it.
- The server renders the finished frame. That is also what people see with reduced motion, without JavaScript and with `?static=1`.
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
- **Don't** use more than one Pip on screen, or let it stand in for the logo.
- **Don't** use gradient text, dot grids, glows or glass effects.
- **Don't** invent customers, quotes, ratings, usage numbers or paid prices.
- The response page on the site is the app's own `ConversationDetail` with sample data (`scenes/sampleResponse.tsx`). Change the app component, not a copy.
- **Don't** let a mock-up do something the app can't do, and label its data as sample or illustrative.
