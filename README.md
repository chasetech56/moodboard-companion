# Moodboard Companion

A mood board that docks beside your design tool. Starter project: Tauri 2 +
React + TypeScript.

## First run on your Mac

1. Install the tools (once):
   - Xcode command line tools: `xcode-select --install`
   - Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
   - Node.js 20 or newer: https://nodejs.org
2. In this folder: `npm install`
3. Start the app: `npm run app`
   The first start compiles the Rust side and takes a few minutes; later
   starts are fast.

To work on the UI in a browser instead: `npm run dev`, then open
http://localhost:1420 (window modes only work in the desktop app).

## What works now

- Canvas: drop, paste or import images; scroll to pan, ⌘ + scroll to zoom,
  Space + drag to pan; drag to move; corner handle to resize.
- N note, P palette, F font card, G grayscale, ⌫ delete.
- Select an image → "Extract palette". Click any swatch to copy it. In the
  inspector: HEX/RGB/HSL, lock swatches, re-extract the unlocked ones, copy as
  CSS variables, contrast check.
- Font cards load any Google Fonts family and show the board's sample text.
- Tick "Pin to dock" on items, then ⌘3 (Dock) or ⌘4 (Float) to see only
  those, always on top. ⌘1 Board, ⌘2 Split (right half of the screen).
- Autosave (browser storage for now; moving to files on disk is the first
  task in `CLAUDE.md`).

## Using Claude Code

Open this folder in a terminal and run `claude`. `CLAUDE.md` gives it the
product context and the next tasks, so you can start with
"Do task 1 from CLAUDE.md".

The app icon in `app-icon.png` is a placeholder. Replace it, then run
`npx tauri icon app-icon.png`.
