// App-wide settings: appearance (theme, accent color) and a couple of
// defaults for newly created boards/font cards. Deliberately separate from
// board content — these aren't part of any board.json and apply the same
// way across every board, so they live in their own localStorage key
// (works identically in the desktop app and the browser preview, unlike
// board storage which forks between disk and localStorage).

import { useEffect, useState } from "react";
import type { FontRole } from "../types";
import { accentPalette } from "./color";

export type Theme = "light" | "dark" | "system";

export type ExportFormat = "png" | "pdf";

/** "floating": Tool Rail/Inspector are rounded cards overlaying the canvas
 *  (the look since tasks 10/26). "docked": the same two panels become
 *  flush, square-cornered sidebars that claim real layout width, Photoshop
 *  -style — a visual/layout choice only, every panel's own contents and
 *  behavior are unaffected either way. */
export type PanelLayout = "floating" | "docked";

export type Settings = {
  theme: Theme;
  /** Hex. Drives --accent/--accent-soft/--accent-text everywhere (see applyAccent). */
  accent: string;
  /** Pre-filled into new boards' "sample text for font cards" field. */
  defaultSampleText: string;
  defaultFontRole: FontRole;
  defaultFontWeight: number;
  /** Whether dragging/resizing snaps to a grid (and the dot background shows
   *  it) — item-to-item edge/center snapping is unaffected either way. */
  gridEnabled: boolean;
  /** Grid spacing in board units, also the dot background's spacing. */
  gridSize: number;
  /** What ⌘E and the command palette's "Export board" export to. */
  defaultExportFormat: ExportFormat;
  /** Output scale multiplier for a board PNG/PDF export (1x/2x/3x). */
  exportScale: number;
  /** The pen tool's color/width on a freshly opened board — after that it's
   *  a per-session choice (see App.tsx's `penStyle` state), same as the rest
   *  of a board's live editing state isn't saved as a setting either. */
  defaultPenColor: string;
  defaultPenWidth: number;
  /** See PanelLayout above. Applies immediately, live, to whatever board is open. */
  panelLayout: PanelLayout;
  /** The Shelf's background clipboard/Desktop-screenshot watcher (see
   *  src-tauri/src/shelf.rs) — off by default, a deliberate privacy choice:
   *  the app never reads the system clipboard unless this is explicitly
   *  turned on. Persisted so it doesn't have to be re-enabled every launch
   *  once you do turn it on; desktop-only (no Tauri backend in the browser
   *  preview to watch anything with). */
  shelfWatchEnabled: boolean;
  /** How many images the Shelf holds before dropping the oldest (both file
   *  and manifest entry). See src-tauri/src/shelf.rs's `set_shelf_max_items`. */
  shelfMaxItems: number;
  /** A second folder (full path, or `null` for none) the Shelf watches for
   *  *any* new image file — unlike the Desktop scan, not limited to
   *  screenshot-named files. See `set_shelf_watch_folder`. */
  shelfWatchFolder: string | null;
  /** Off by default (opening a board always lands in Board mode, same as
   *  every release before this setting existed). When on, reopening a board
   *  restores whichever window mode it was last switched to — `Board.lastMode`
   *  has been recorded since task 2, but nothing acted on it until now. */
  rememberLastMode: boolean;
  /** Off by default (⌫/Delete removes the selection immediately, same as
   *  every release before this setting existed — ⌘Z already undoes it).
   *  When on, deleting one or more items asks first. */
  confirmDeleteItems: boolean;
  /** Whether the first-launch onboarding tour has been shown (or skipped).
   *  Not a user-facing preference — nobody "turns this on" — just a flag so
   *  it's shown exactly once per install (persisted the same way as every
   *  other setting, so it survives an app update). Settings' About section
   *  has a "Replay welcome tour" button that re-shows it without touching
   *  this flag until the tour is finished/skipped again. */
  hasOnboarded: boolean;
  /** "home" (default, every release before this setting existed): launch
   *  always shows Home. "lastBoard": launch opens whichever board was most
   *  recently modified instead — the same board Home's own "Continue where
   *  you left off" card already points at (same `listBoardsFromDisk()`
   *  sort, first entry), so this doesn't invent a second notion of "last
   *  board". Desktop-only; browser preview has no Home/multi-board to pick
   *  a "last" one from. */
  startupBehavior: "home" | "lastBoard";
  /** Off by default. When on, disables the app's own CSS hover/transition
   *  animations (nav highlights, button hovers, the accent-swatch scale) —
   *  an accessibility preference, not a performance one; nothing here was
   *  ever expensive enough to need disabling for speed. */
  reduceMotion: boolean;
  /** A hex to derive new notes' paper color from (see `notePalette`), or
   *  `null` (default) for the ordinary themed yellow. Existing notes are
   *  never affected — this only applies to a note created after the change. */
  defaultNoteColor: string | null;
  /** A free-text local identity — used only as the "author" on a board's own
   *  change-history log (ChangeEntry, task 49), in place of the generic
   *  "You" every entry used before this setting existed. Not an account:
   *  nothing is sent anywhere, it never affects which boards you can open,
   *  and it's not shown anywhere board content itself is shown (exports,
   *  the canvas). Blank (default) keeps the original "You". */
  displayName: string;
  /** A folder (full path, or `null` for none) to mirror every board into as
   *  a safety copy — `~/Moodboards` is copied to
   *  `<backupDir>/Moodboards-backup/` after each save plus a manual "Back up
   *  now" button (task 55). Backup ≠ sync: no accounts, no merge, no restore
   *  UI — it exists only so losing a Mac doesn't lose every board. */
  backupDir: string | null;
  /** When `run_backup` last completed (epoch ms), shown in Settings → Storage. */
  lastBackupAt: number | null;
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  accent: "#2F6FED",
  defaultSampleText: "The quick brown fox",
  defaultFontRole: "heading",
  defaultFontWeight: 600,
  gridEnabled: true,
  gridSize: 24,
  defaultExportFormat: "png",
  exportScale: 2,
  defaultPenColor: "#6B6B6B",
  defaultPenWidth: 2.5,
  panelLayout: "floating",
  shelfWatchEnabled: false,
  shelfMaxItems: 24,
  shelfWatchFolder: null,
  rememberLastMode: false,
  confirmDeleteItems: false,
  hasOnboarded: false,
  startupBehavior: "home",
  reduceMotion: false,
  defaultNoteColor: null,
  displayName: "",
  backupDir: null,
  lastBackupAt: null,
};

const STORAGE_KEY = "moodboard-settings";

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage full/unavailable: settings just won't persist this session.
  }
}

/** Applies `data-theme` to the document root. "system" removes the attribute
 *  and lets the `@media (prefers-color-scheme: dark)` CSS block decide, so
 *  it also tracks a live OS theme change without any extra listener here. */
function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

/** Sets --accent/--accent-soft/--accent-text on the document root, derived
 *  from whatever hex the user picked (see `accentPalette`). */
function applyAccent(hex: string): void {
  const { accent, soft, text } = accentPalette(hex);
  const root = document.documentElement.style;
  root.setProperty("--accent", accent);
  root.setProperty("--accent-soft", soft);
  root.setProperty("--accent-text", text);
}

/** Sets/clears a plain attribute `styles.css` keys a blanket
 *  `transition: none !important` override off of. */
function applyReduceMotion(on: boolean): void {
  const root = document.documentElement;
  if (on) root.setAttribute("data-reduce-motion", "true");
  else root.removeAttribute("data-reduce-motion");
}

/** Applies the given settings to the document immediately — used once at
 *  startup before React has mounted anything, so there's no flash of the
 *  default theme/accent before `useSettings` first runs. */
export function applySettings(settings: Settings): void {
  applyTheme(settings.theme);
  applyAccent(settings.accent);
  applyReduceMotion(settings.reduceMotion);
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  useEffect(() => {
    applySettings(settings);
    saveSettings(settings);
  }, [settings]);

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  return [settings, update];
}
