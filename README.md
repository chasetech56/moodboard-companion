# Moodboard Companion

A desktop mood board that docks beside a design tool (Figma, Photoshop,
Affinity). Collect references on an infinite canvas, add notes, palettes
and font candidates, then keep the board open on a second screen or
docked beside your design app while you work.

Local-first: every board lives on your Mac under `~/Moodboards/`. No
accounts, no sync, no cloud dependency — opt-in backup to a folder you
choose (iCloud/Dropbox-compatible) is the closest thing to sync.

Built with [Claude Code](https://claude.com/claude-code). `CLAUDE.md` is
the project's own running spec and build log — every feature below has a
detailed entry there covering the decisions, trade-offs and verification
behind it.

## Features

- **Infinite canvas** — pan, zoom, drag with snapping (to other items or a
  grid), marquee select, undo/redo, lock and group items, viewport
  virtualization so large boards stay smooth.
- **Item types** — images (with crop and opacity), sticky notes (that can
  attach to another item with an arrow), color palettes (extracted from an
  image or picked with an eyedropper), font cards (installed fonts +
  Google Fonts, real weights/italics), dashed sections for grouping,
  comments, tags, and a small wireframing kit (shapes, lines, text labels,
  a pressure-free pen tool).
- **Four window modes** — Board, Split (half the screen), Dock and Float
  (pinned items only, always-on-top, adjustable opacity), plus a global
  shortcut (⌃⌥M) to show/hide Float from any app.
- **Home screen** — recent boards, full-text search across notes, colors,
  fonts, sections, tags, comments and text labels, board templates, tabs
  for multiple open boards.
- **The Shelf** — opt-in background capture of clipboard images and
  Desktop screenshots, plus a browser bookmarklet, so references you grab
  while browsing show up ready to drop onto a board.
- **Exports** — board as PNG/PDF or a read-only HTML page; palettes as
  ASE, CSS variables or JSON; a whole board as a `.zip` package for
  hand-off/import elsewhere.
- **Versioning** — named snapshots you can restore, a per-board activity
  log, and a command palette (⌘K) for everything above.
- **Auto-backup** — one-directional mirroring of `~/Moodboards` to a
  folder you pick, so losing the Mac doesn't lose every board.

See `docs/PRD.md` for the product spec and `CLAUDE.md` for the full,
task-by-task build history.

## Stack

Tauri 2 (Rust shell) + React 19 + TypeScript + Vite. No UI framework —
the canvas is plain DOM with a CSS transform. See the "Stack" section in
`CLAUDE.md` for the full dependency list and why each one was chosen.

## Getting started (macOS)

1. Install the tools (once):
   - Xcode command line tools: `xcode-select --install`
   - Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
   - Node.js 20 or newer: https://nodejs.org
2. In this folder: `npm install`
3. Start the app: `npm run app`
   The first start compiles the Rust side and takes a few minutes; later
   starts are fast.

To work on the UI alone in a browser: `npm run dev`, then open
http://localhost:1420 — window modes and anything backed by the Tauri
Rust side (multi-board Home screen, Settings' desktop-only sections,
Shelf, backup, exports) don't work there; it's for frontend UI work on
the single board it keeps in browser storage.

Windows is a build target (see `CLAUDE.md` tasks 17/44 for what's
cross-platform so far and what's still macOS-only). The **Windows build**
GitHub Actions workflow makes an unsigned installer: run it from the Actions
tab, or push a `v*` tag, then download it from the run's artifacts. Windows
SmartScreen warns on first launch because it isn't signed. The app hasn't
been tested on a real Windows PC yet.

## Commands

| Command              | What it does                                   |
| --------------------- | ----------------------------------------------- |
| `npm run app`         | Desktop app, hot-reloaded (Tauri dev)            |
| `npm run dev`         | UI only, in a browser, at localhost:1420         |
| `npm run typecheck`   | TypeScript, no emit                              |
| `npm run test`        | Unit tests (vitest), one-shot                    |
| `npm run test:watch`  | Unit tests, watch mode                           |
| `npm run build`       | Frontend production build                        |
| `npm run app:build`   | Signed/bundled desktop app                       |

Rust side: `cargo build` / `cargo check` / `cargo clippy` from
`src-tauri/`.

## Project layout

- `src/` — React/TypeScript frontend (components, `store.ts`'s reducer,
  `lib/` for pure logic).
- `src-tauri/` — Rust backend: storage, fonts, export, backup, the Shelf,
  the Figma-plugin receiver.
- `figma-plugin/` — a small "send to Moodboard" Figma plugin (spike, not
  yet verified in a real Figma install — see `CLAUDE.md` task 56).
- `docs/PRD.md` — the product spec.
- `CLAUDE.md` — full build log, one detailed entry per finished task, plus
  the current task list and conventions. The best place to understand why
  something works the way it does.

## Using Claude Code

Open this folder in a terminal and run `claude`. `CLAUDE.md` gives it the
product context and the next tasks, so you can start with something like
"do the next task in CLAUDE.md."

## Status

Internal/personal project, pre-launch. See `LICENSE` — all rights
reserved; the code is public for reference, not for reuse.
