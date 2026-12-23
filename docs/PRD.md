# PRD summary

The full PRD lives in the "Moodboard Companion App — PRD" doc. This is the
short version for coding agents, updated to match what v1 actually shipped.

## Problem

Designers gather references from many places. Turning them into a working
board means juggling windows, re-picking colors by hand and losing font ideas
in notes. Most mood board tools are built to present a board, not to work
beside one.

## Target user (first segment)

Professional UI/product and visual designers who work in desktop design tools
(Figma desktop, Photoshop, Affinity, Illustrator) on macOS, alone. This is
the first segment because the "dock beside your tool" value is strongest for
someone already inside a desktop creative app; browser-only Figma users are
deprioritized until the Figma plugin (below) exists.

## Bet

A board that is useful during the design session: one click copies a hex
code, font cards show your own words in the real typeface, and the window
docks beside the design app or stays on top.

Made measurable by one north-star metric: **board-open share** — the fraction
of a design session during which the board stays open. A board people leave
open while they work is a board doing its job.

## Competitive position

- **PureRef** — floating always-on-top reference board; the closest
  incumbent, but present-only: no color workflow, no type, no notes-as-items.
- **FigJam / Milanote** — collaborative canvases, built to brainstorm and
  present, browser-first, not to sit beside a desktop tool.
- **Eagle** — an asset library, not a working board.

Wedge: work beside the board, not present it. Color and type are first-class
working tools (one-click copy, live font preview), not just placed images.

## v1 scope (shipped)

- **Canvas**: infinite, pan/zoom/move/resize, marquee + multi-selection,
  group, lock, sections, item snapping and grid snap, alignment/zoom-fit
  tools, arrows, notes that attach to items, shapes/lines/text and a pen
  drawing tool, per-image opacity and non-destructive crop. Smooth with
  200+ images under typical use (thumbnails, level-of-detail, and viewport
  virtualization).
- **Import**: drag-drop, paste, file picker, URL, a Shelf that captures
  clipboard/screenshot images in the background, and a bookmarklet.
- **Palettes**: manual or k-means extracted from an image; lock and
  re-extract; copy as HEX/RGB/HSL; WCAG contrast check; eyedropper; color
  suggestions; export as ASE / CSS variables / JSON.
- **Font cards**: installed + Google Fonts, shared sample text, role and
  weight, each option previewed in its real typeface.
- **Organization**: a Home screen with an "All boards" grid, full-text
  search, tags and tag filtering, board templates, tabs for open boards, a
  Photoshop-style layers panel, and a command palette.
- **Window modes**: Board, Split (half screen), Dock (360 px, always on
  top), Float (small, always on top, adjustable opacity), plus a global
  shortcut to toggle Float from any app.
- **Local persistence**: autosave to `~/Moodboards/`, lazy-loaded
  full-resolution images, named version snapshots, and export/import of a
  whole board as a single `.zip` (plus PNG/PDF/read-only-HTML export).
- **Settings/theming**: theme, accent color, startup behavior, reduce
  motion, grid/pen/export defaults, docked-vs-floating panels, display name.

## Not in v1

Accounts, real-time collaboration and sync, AI features, mobile apps, font
licensing or downloads, and an inspiration feed. Full Windows/Linux support
(Mac first; several shell-outs already have partial fallbacks).

## Safety net (new)

Local-first is retained, but "no accounts" must not mean "no backup": losing
a Mac must not lose every board. Opt-in automatic backup to a user-chosen
folder (iCloud/Dropbox-compatible) ships before private beta, alongside the
existing `.zip` export. This is backup, not sync — no collaboration.

## Success metrics

- **North star**: board-open share per design session.
- **Time-to-first-value**: install → first image on board, target < 60s.
- **Color value**: hex copies per session.
- **Type value**: font cards created per session.
- **Retention**: % of users who open a board on 2+ days in week one.
- **Go/no-go after interviews**: ≥ 5/8 interviewees describe the "board
  beside the app" need unprompted.

## Product principles

- Keyboard-first: every action has a shortcut.
- Accessible: UI text at WCAG AA contrast, real focus states, ARIA-correct
  controls — a real differentiator in this category.
- One click copies anything copyable (hex, font name, CSS) with a toast.
- Real typefaces everywhere a font is shown, including the picker itself.

## Roadmap

1. **Validate the companion concept**: 5–8 designer interviews, plus a
   clickable prototype of the dock/float modes and the one-click
   color/type workflows (these can't be shown on a blank canvas).
2. **Canvas core**.
3. **Color and type**.
4. **Companion modes** (Dock/Float/Split, global shortcut).
5. **Safety net**: opt-in automatic backup.
6. **Acquisition**: a minimal "send selection to Moodboard" Figma plugin
   (moved up from post-launch — it is where the users already are).
7. **Private beta**: signed and notarized Mac build.
8. **Launch**, if it goes public.
