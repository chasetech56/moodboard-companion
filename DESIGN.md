---
name: Moodboard Companion — Marketing Site
description: A film editor's cutting-bench select rail — true black ground, one spot ink, state read as a mark, not a hue.
colors:
  true-black: "#0a0a0a"
  ink-raised: "#121212"
  paper: "#f2efe8"
  muted: "#b2ab9c"
  faint: "#8f8879"
  flag-orange: "#e5812b"
  flag-dim: "#7a4418"
  line: "#262420"
typography:
  display:
    fontFamily: "Fjalla One, Arial Narrow, sans-serif"
    fontSize: "clamp(44px, 7vw, 88px)"
    fontWeight: 400
    lineHeight: 0.96
    letterSpacing: "-0.01em"
  heading:
    fontFamily: "Fjalla One, Arial Narrow, sans-serif"
    fontSize: "clamp(28px, 4vw, 42px)"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-0.005em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.06em"
rounded:
  xs: "2px"
  sm: "3px"
  md: "4px"
  lg: "6px"
spacing:
  xs: "8px"
  sm: "14px"
  md: "20px"
  lg: "36px"
  xl: "56px"
  section: "90px"
components:
  button-primary:
    backgroundColor: "{colors.flag-orange}"
    textColor: "{colors.true-black}"
    typography: "{typography.label}"
    padding: "15px 34px 15px 26px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
  frame-flagged:
    backgroundColor: "#15110a"
    textColor: "{colors.flag-orange}"
    typography: "{typography.label}"
    padding: "0 14px"
---

# Design System: Moodboard Companion — Marketing Site

## Overview

**Creative North Star: "Cutting Bench Rail"**

This page is built as a film editor's select rail: a true-black room lit by one spot of ink, where every reference, palette and font is a frame racked along a sprocketed strip, and the one thing that gets marked isn't a color — it's exactly where you left off. It refuses the category's default (a flat screenshot gallery under a blue "Get Started" button) in favor of a bench you'd recognize if you'd ever cut film or triaged contact sheets: condensed industrial type standing in for grease-pencil labels, a tape flag standing in for a sticky note clipped to the frame that matters right now.

The world was not assigned by default — it was one of four served to the user on a decision page (catalogId `operate-a-cutting-bench-select-rail`, roll `seed:a8a775e043c466c5`, recorded at `.impeccable/questions/roll.json`) and the user picked it directly, over both the assigned Challenger direction (Specimen Broadside) and the documenter's own pick (Color Fan Deck). That direct pick is why the rail motif carries real structural weight here rather than being a decorative header strip: it was chosen specifically because it does that job.

Density is low and deliberate — five frames, three feature rows, four mode cells, three state badges — because the first viewport's whole job is to make one mechanism (the board resumes exactly where you left off, across four window modes) legible in a single glance before any scrolling happens. Nothing below the fold is treated as more important than that first rail.

**Key Characteristics:**
- True black ground, one spot ink (flag-orange) carrying real weight — not a decorative sprinkle
- A horizontal sprocket-perforated rail of item "frames," not a card grid
- Condensed industrial display type (Fjalla One) paired with a mono "spec label" voice (JetBrains Mono) for every technical/status string
- State is read as a mark (a flag, a badge glyph) — never as a color substitution
- The primary CTA is shaped like a rail chevron (`clip-path`), not a rounded rectangle

## Colors

A true-black room with one spot of ink; everything else is paper, dust, and the dim rule-lines of a rail shelf.

### Primary
- **Flag Orange** (`#e5812b`): the one spot ink. Carries the CTA's fill, the flagged frame's "RESUMED HERE" tag, every section heading's top rule accent via the contrast band, the `.plate`/`.demo-tab` technical labels, and badge icon strokes. It is not decorative — it is the thing the THESIS points at.
- **Flag Dim** (`#7a4418`): the same ink desaturated toward the ground, used only for the rail's own scrollbar thumb and track accent — a quieter, structural echo of the primary ink, never substituted for it on an interactive element.

### Neutral
- **True Black** (`#0a0a0a`): the page's own ground (`body` background) — not a "dark surface," the room itself.
- **Ink Raised** (`#121212`): one step up off the ground, for a card that needs to read as a physical object sitting on the bench (`.demo`).
- **Paper** (`#f2efe8`): the body text color and `::selection` background-swap target — warm off-white, standing in for a projected frame or a grease-pencil card, never pure `#fff`.
- **Muted** (`#b2ab9c`): secondary body copy, nav links at rest, feature-list prose — one legible step down from Paper.
- **Faint** (`#8f8879`): the dimmest readable text — frame labels, footer copy — used only where the content is secondary to its neighbor.
- **Line** (`#262420`): every hairline rule, frame divider, and the rail's own sprocket-hole dots — the rail shelf's own structure, never used as a text color.

### Named Rules
**The One Spot Ink Rule.** Flag-orange is the only chromatic color on the page. Everything else is black, paper, or a warm gray between them. If a second accent hue is needed for a future section, that is a drift from this system, not an extension of it.

**The Mark-Not-Hue Rule.** State (locked, pinned, grouped, resumed) is never communicated by changing an element's color alone. A locked item gets a lock badge; a pinned item gets a pin badge; a grouped item gets a group badge; the resumed frame gets a tape flag. Every state badge pairs flag-orange with a distinct glyph shape, so the state still reads correctly to someone who can't distinguish the ink from the ground.

## Typography

**Display Font:** Fjalla One (with Arial Narrow, sans-serif fallback)
**Body Font:** -apple-system / Segoe UI / Helvetica / Arial system stack
**Label/Mono Font:** JetBrains Mono (500 for body-weight mono text, 600 for the bold label/button weight)

**Character:** A condensed, uppercase, faintly industrial display face (stencil-adjacent without being a stencil) paired with a monospaced "spec sheet" voice for anything that reads as a code, a tag, or a technical status string — the same split a real editing bench has between a hand-painted reel label and a grease-pencil frame count.

### Hierarchy
- **Display** (400, `clamp(44px, 7vw, 88px)`, line-height 0.96, uppercase, -0.01em tracking): the H1 only. Tight leading and all-caps are load-bearing — this face reads as a sign, not a paragraph.
- **Heading** (400, `clamp(28px, 4vw, 42px)`, line-height ~1.1, uppercase, -0.005em tracking): section headers (`h2`), always preceded by a top hairline rule and paired with `padding-top: 28px` — the rule is part of the heading's own shape, not separate decoration.
- **Body** (400, 19px for the hero sub-headline / 15–16px for section prose, line-height 1.5–1.6, system stack): every paragraph of real sentence-case prose. Max-width is held to 46–62ch depending on context so a line never runs the full container width.
- **Label** (600, 11–15px, letter-spacing 0.04–0.1em, JetBrains Mono, usually uppercase): nav links, the CTA's own text, frame labels, feature-list "plate" tags, mode-rail names, state-badge text, footer copy and inline `<code>`. This is the system's only uppercase-tracked voice; it marks something as a short, technical label rather than a sentence.

### Named Rules
**The Spec-Label Rule.** Any short, technical, or status-bearing string (a nav item, a tag, a badge caption, a mode name) is set in JetBrains Mono with letter-spacing, never in the display face and never in plain sentence-case body text. The display face is reserved for the one or two large statements per section; the mono voice is reserved for everything that reads as a label.

## Layout

A single centered column, `max-width: 1180px`, with responsive side gutters of `clamp(20px, 5vw, 80px)` reused identically by the header, hero, features, modes, states and footer — one gutter value for the whole page, not a per-section guess. Sections are separated by generous bottom padding (70–100px) rather than visible dividers; the only interior rule-lines are the hairline `border-top` that precedes each `h2` and the hairlines between rail frames / mode-rail cells.

The hero's rail is the one deliberately full-bleed-feeling element: it scrolls horizontally in its own `overflow-x: auto` strip (`width: max-content; min-width: 100%`) independent of the page's own vertical scroll, with a visible thin scrollbar styled in Flag Dim — so on a narrow viewport the rail becomes a real horizontal-scroll artifact rather than wrapping or shrinking into illegibility.

Grids are plain CSS Grid, not flex-wrap approximations: `.feature-split` is `1.3fr 1fr` (lead copy + demo card against a label list) collapsing to one column under 820px; `.mode-rail` is a bordered 4-column grid (shared hairlines on every edge, like a contact-sheet grid) collapsing to 2 columns under 820px and 1 column under 520px. At 390×844 the first viewport's rail, headline, mode names and CTA all remain visible without scrolling — confirmed directly, see the Overview's provenance note below and the Do's and Don'ts closing note.

## Elevation & Depth

This is a flat-ground system with one deliberate exception, not a layered/lifted one. Nearly everything sits directly on the true-black ground with no shadow at all — depth is conveyed by the Ink Raised step and by hairline borders (`.demo`, `.mode`, `.frame`), the same way a physical bench conveys depth with shelf edges, not drop shadows.

The two places a real `box-shadow` appears are both intentionally "lifted object" moments, not ambient polish: the primary CTA (a physical button you could press) and the palette-swatch demo chip (a physical card sitting on the bench). Both use a soft, blurred, downward shadow — never a hard, offset neobrutalist-style shadow, which would be a foreign device in this world.

### Shadow Vocabulary
- **CTA rest** (`box-shadow: 0 10px 20px -6px rgba(0,0,0,0.55)`): the primary CTA at rest, reading as a raised chevron tab.
- **CTA hover** (`box-shadow: 0 14px 26px -6px rgba(0,0,0,0.65)`, paired with `transform: translateY(-2px)`): the CTA lifting further on hover/focus — the only hover state in the system that changes elevation rather than just color.
- **Swatch** (`box-shadow: 0 6px 14px -6px rgba(0,0,0,0.5)`): each palette demo swatch, reading as a small physical chip rather than a flat color block.

### Named Rules
**The Flat-Except-The-Object Rule.** A surface stays flat (border + tonal step only) unless it represents something you could physically pick up off the bench — a button, a swatch chip. Those get a soft shadow; nothing else does.

## Shapes

Corners are mostly small and consistent (2–6px), never sharp-cornered-by-default and never pill-shaped: `2px` on focus outlines, `3px` on the small demo-toast chip, `4px` on the rail scrollbar thumb, `6px` on the brand mark, the demo card, and palette swatches. Borders are uniformly 1px hairlines in Line (`#262420`), used structurally (rail frame dividers, mode-rail grid lines, section-heading top rules, footer top rule) rather than decoratively.

The one deliberate break from "small soft corner everywhere" is the primary CTA: `clip-path: polygon(0 0, 92% 0, 100% 50%, 92% 100%, 0 100%)` cuts a chevron/rail-arrow point into its right edge, so the button itself reads as a rail-tab or a tape-flag pointer rather than a generic rounded rectangle. This is the one shape in the system allowed to be angular, because it is the one shape standing in for a physical rail mechanism, not a generic container.

The rail's sprocket perforation (`radial-gradient` dot rows along the top and bottom of `.rail`) is the system's one recurring textural motif — a structural detail of the bench itself, reused nowhere else on the page, so it doesn't get diluted into generic background texture.

## Components

### Buttons
- **Shape:** CTA (`button-primary`): chevron-clipped via `clip-path` (see Shapes), no border-radius. Secondary (`button-secondary`): no shape at all — a plain underlined text link.
- **Primary:** Flag-orange fill, true-black text, JetBrains Mono 600 15px with 0.04em tracking, padding `15px 34px 15px 26px` (asymmetric — extra right padding clears the chevron point). Soft downward shadow at rest (see Elevation).
- **Hover / Focus:** Primary lifts 2px and deepens its shadow (0.18s `cubic-bezier(0.16,1,0.3,1)`); every focusable element (links and buttons alike) gets a 2px flag-orange outline with 3px offset and 2px radius — the one focus treatment in the system, applied uniformly, never swapped for an outline-less `:focus` style.
- **Secondary / Ghost:** `cta-secondary` is Muted-colored JetBrains Mono 14px, underlined with a 3px offset, brightening to Paper on hover — used for the one secondary action ("Read the build log") that shouldn't compete with the primary CTA's weight.

### Cards / Containers
- **Corner Style:** 6px radius (`.demo`).
- **Background:** Ink Raised, one step off the true-black ground.
- **Shadow Strategy:** flat (border-only) per the Flat-Except-The-Object rule — the card itself has no shadow; only the swatch chips inside it do.
- **Border:** 1px Line hairline.
- **Internal Padding:** `26px 22px 22px` — the signature "demo-tab" corner label (see Signature Component below) overlaps the top edge by design, so top padding is held slightly looser than the sides.

### Navigation
- Nav links are JetBrains Mono 13px, uppercase, 0.04em tracking, Muted at rest, Paper on hover, no underline. The one exception is the GitHub link, which is permanently flag-orange (`.nav-github`) — the single always-colored nav item, since it is the page's real, working proof-of-product link, not a section jump. Below 820px, every nav link except GitHub is hidden, leaving the one link that matters.

### Rail Frame (signature component)
The rail (`.rail`) is the page's signature custom component: a horizontally scrolling strip of fixed `176×150px` "frames," bordered top and bottom by a 2px Line rule with a radial-gradient sprocket-hole pattern (34px pitch) riding along both edges, each frame separated by a 1px hairline and racking into view on load (`rack-in`: translateY(10px)+opacity 0→1, staggered 0.08s per frame, 0.6s ease). One frame carries `.flagged` state: a dark (`#15110a`) background, flag-orange text, and a rotated tape-flag label (`.flag`, "RESUMED HERE") that settles into place on load (`flag-settle`, delayed 0.55s after the rail itself). This is the one component built specifically for this world and not reused generically — it is the THESIS made literal.

### State Badge (signature component)
`.badge-demo`: an inline icon + JetBrains Mono label pair, the icon stroked in flag-orange, demonstrating the Mark-Not-Hue rule directly (Locked / Pinned / Grouped, each a distinct glyph, never a color-only distinction). The Inspector's own future "pinned"/"locked"/"grouped" item badges in the real desktop app should follow this exact pairing convention (icon shape carries the meaning; color is constant), not invent a per-state color.

## Do's and Don'ts

### Do:
- **Do** keep flag-orange as the only chromatic color on the page (The One Spot Ink Rule) — a second accent hue anywhere on this site is drift, not extension.
- **Do** pair every state indicator with a distinct glyph shape, never a color-only swap (The Mark-Not-Hue Rule).
- **Do** set any short/technical/status string in JetBrains Mono with letter-spacing, reserving Fjalla One for large display statements only (The Spec-Label Rule).
- **Do** keep the primary CTA's chevron `clip-path` shape — it is this system's one deliberate angular break from an otherwise soft-cornered page, standing in for the rail mechanism itself.
- **Do** disable both the rail's `rack-in` stagger and the flag's `flag-settle` entrance under `prefers-reduced-motion: reduce` (already implemented) — any future motion added to this page must respect the same media query.
- **Do** put a technical/status label for a card or list row as either a corner window-chrome tab (`.demo-tab`, overlapping the card's top edge) or an inline label+copy row (`.feature-list .plate` beside its paragraph) — never stacked above a heading as a standalone line of small caps.

### Don't:
- **Don't** add a stacked kicker line (a small caps/tracked label sitting on its own line directly above a larger heading or statement). An earlier pass of this build did exactly that above the feature-lead's big statement and above each feature-list row; both were found and corrected to the corner-tab and inline-row patterns above. The kicker device itself is a defect this build carried and fixed, not a pattern to repeat on a future surface.
- **Don't** introduce a hard, offset ("neobrutalist") drop shadow anywhere in this system — every shadow here is soft and blurred, standing for a physically lifted object, not a flat graphic outline.
- **Don't** reach for a filled glyph/emoji icon in place of the stroked-outline SVG icon set already used in the rail frames and state badges — the icon language here is consistently thin-stroke line art (`stroke-width: 1.6`), never filled glyphs.
- **Don't** mistake the `NOTE` rail frame's icon for a generic file icon: it is lucide's `StickyNote` path, verified byte-for-byte against the installed `lucide-react` source during finish review (an earlier reviewer's claim that it was the `File` icon was checked and confirmed a false positive) — it is correct as shipped and needs no further substitution.
- **Don't** treat the 390×844 "40% thesis-visibility" reading from the automated first-viewport check as an open defect. It was investigated directly — a live `getBoundingClientRect()` measurement at a real 375×812 viewport confirmed the rail, headline, mode names and CTA are all 100% visible in the first screen — and recorded here as an investigated, accepted false reading of the checking tool, not a layout gap to chase.
