# PRD summary

The full PRD lives in the "Moodboard Companion App — PRD" doc. This is the
short version for coding agents.

## Problem

Designers gather references from many places. Turning them into a working
board means juggling windows, re-picking colors by hand and losing font ideas
in notes. Most mood board tools are built to present a board, not to work
beside one.

## Bet

A board that is useful during the design session: one click copies a hex
code, font cards show your own words in the real typeface, and the window
docks beside the design app or stays on top.

## v1 scope (P0)

- Infinite canvas: pan, zoom, move, resize, group, lock; smooth with 200+
  images under typical use (zoomed in, or panning a sparse board) — a real
  300-image test found a known rendering-engine cost when very many images
  are simultaneously visible at once while zoomed out (see CLAUDE.md task 37
  for the investigation; left as-is for now, revisit if real boards hit this
  scale in practice).
- Import by drag-drop, paste, file picker and URL.
- Notes that attach to items; arrows.
- Palette cards: manual or extracted from an image; lock and re-extract;
  copy as HEX/RGB/HSL; contrast check.
- Font cards: Google Fonts and installed fonts, shared sample text, role,
  weight.
- One board per project, autosaved locally.
- Window modes: Board, Split (half screen), Dock (360 px, always on top),
  Float (small, always on top, opacity).

## Not in v1

Accounts and real-time collaboration, an inspiration feed, AI features,
mobile apps, font licensing or downloads.

## Roadmap

1. Validate (week 1): prototype + 5–8 designer interviews.
2. Canvas core (weeks 2–4).
3. Color and type (weeks 5–6).
4. Companion modes (weeks 7–8).
5. Private beta (weeks 9–10): signed and notarized Mac build.
6. Launch (weeks 11–14), if it goes public.
