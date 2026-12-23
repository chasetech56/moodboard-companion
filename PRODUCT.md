# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS, no build step or framework — hosted on GitHub Pages
directly from this repo (chasetech56/moodboard-companion), e.g. from a
`/docs` or `/site` folder. This is the stack for the marketing website
itself; the product it markets (Moodboard Companion) is a separate Tauri
2 + React + TypeScript desktop app.

## Users

Professional UI/product and visual designers who work in a desktop
design tool (Figma desktop, Photoshop, Affinity, Illustrator) on macOS,
working alone, during an active design session. Browser-only Figma
users are a secondary, deprioritized segment until the Figma plugin
(currently an unverified spike) is confirmed working.

## Product Purpose

Moodboard Companion is a local-first desktop mood board app that docks
beside a design tool. Designers collect references, notes, color
palettes and font candidates on an infinite canvas, then keep the board
open — on a second screen, or floating/docked on top — while they work,
so color and type decisions happen without leaving the design app.
Success is measured by one north-star metric: **board-open share**, the
fraction of a design session the board stays open.

## Positioning

"Work beside the board, not present it." Against the closest incumbents:
- **PureRef** — floating always-on-top reference board, but present-only:
  no color workflow, no type, no notes-as-items.
- **FigJam / Milanote** — collaborative canvases built to brainstorm and
  present, browser-first, not built to sit beside a desktop tool.
- **Eagle** — an asset library, not a working board.

The mechanism a neighboring product can't truthfully copy without
becoming this product: one-click color copy, font cards rendered in
their real typeface with the board's own sample text, and window modes
(Dock/Float, always-on-top, a global show/hide shortcut) built
specifically to stay present during an active session rather than to be
opened, viewed, and closed.

## Operating Context

Used during an active design session on macOS, running alongside a
desktop design tool (most often Figma desktop) — either on a second
monitor or as a small floating/docked window layered over the design
app. Boards persist to `~/Moodboards/<board-name>/` on disk; an opt-in
one-directional backup mirrors that folder to a user-chosen location
(iCloud/Dropbox-compatible). No accounts, no real-time collaboration.

## Capabilities and Constraints

Shipped in v1 (see `docs/PRD.md` and `CLAUDE.md` for full detail):
- **Canvas**: infinite pan/zoom/move/resize, marquee + multi-select,
  grouping, locking, dashed "sections," item + grid snapping, align/
  distribute/zoom-fit, arrows between notes and items, shapes/lines/
  text/pen-drawing tools, per-image opacity and non-destructive crop.
  Stays smooth with 200+ images (thumbnails, level-of-detail rendering,
  viewport virtualization).
- **Import**: drag-drop, paste, file picker, remote URL, a background
  "Shelf" that captures clipboard/screenshot images, a browser
  bookmarklet.
- **Palettes**: manual or k-means-extracted from an image; lock/
  re-extract; HEX/RGB/HSL copy; WCAG contrast check; eyedropper; color
  suggestions; export as ASE/CSS variables/JSON.
- **Font cards**: installed system fonts + Google Fonts, shared sample
  text, role and weight, each option previewed in its real typeface.
- **Organization**: Home screen with recent/all-boards grid, full-text
  search (notes/colors/fonts/sections/tags/comments/text labels),
  tags and tag filtering, board templates, tabs for multiple open
  boards, a Photoshop-style layers panel, a command palette (⌘K).
- **Window modes**: Board, Split (half screen), Dock (360px sidebar,
  always on top), Float (small, always-on-top, adjustable opacity), plus
  a global keyboard shortcut to toggle Float from any app.
- **Persistence**: autosave, lazy-loaded full-resolution images, named
  version snapshots with restore, export/import a whole board as a
  `.zip`, export a board as PNG/PDF/read-only HTML.
- **Settings/theming**: light/dark/system theme, custom accent color,
  startup behavior, reduce-motion, grid/pen/export defaults, docked-vs-
  floating panel layout, display name (used only to label the local
  activity log — not an account).

Explicit v1 non-goals: accounts, real-time collaboration/sync, AI
features, mobile apps, font licensing/downloads, an inspiration feed.
Full Windows/Linux support is not yet done (macOS first; several native
shell-outs already have partial Windows/Linux fallbacks).

Terminology: a **board** is one mood-board project (its own folder under
`~/Moodboards/`); the **Shelf** is the background capture queue; window
modes are named **Board / Split / Dock / Float**.

## Brand Commitments

Name: **Moodboard Companion**. App icon exists at `app-icon.png` — a
dark rounded-square mark with a muted earth-tone palette strip and a
pill/bar beneath it (not a placeholder; already in production use for
the desktop app bundle). A GitHub social-preview image already exists at
`docs/social-preview.png` (dark theme, accent blue, a loosely scattered
note/palette/image/font-card arrangement), giving an established visual
direction for the product (not yet formalized as a design system).

The GitHub repo (chasetech56/moodboard-companion) is public for
reference but all-rights-reserved (`LICENSE`) — not open source for
reuse. Internal/pre-launch project; pricing is not decided. Built by one
person using Claude Code.

## Evidence on Hand

- `docs/PRD.md` — the full product spec (problem, target user, bet,
  competitive position, v1 scope, success metrics, roadmap).
- `CLAUDE.md` — the complete build log: one detailed, verified entry per
  shipped feature/task.
- `app-icon.png` — the real app icon (1024×1024).
- `docs/social-preview.png` — an existing branded illustration of the
  product (dark theme, note/palette/image/font cards on a canvas).
- No real screenshots of the running desktop app exist on disk yet. No
  user testimonials, case studies, press mentions, pricing, or usage
  metrics exist — state absences on the site rather than fabricate them.

## Product Principles

- Work beside the board, not present it — useful *during* the session,
  not just for reviewing it afterward.
- Local-first: boards live on the user's machine; no account required,
  ever, to use the product.
- Keyboard-first: every action has a shortcut; one click copies anything
  copyable (hex, font name, CSS) with a toast confirmation.
- Real typefaces everywhere a font is shown, including the picker
  itself — never a placeholder label for a font name.

## Accessibility & Inclusion

UI text at WCAG AA contrast, real focus states, ARIA-correct controls —
an established product convention for the desktop app itself (see
CLAUDE.md's "Conventions" section), which this website should match.
