import { useCallback, useEffect, useRef, useState } from "react";
import { useBoardStore } from "./store";
import type { ColorFormat, ImageItem, PaletteItem, WindowMode } from "./types";
import { Canvas, type CanvasHandle } from "./components/Canvas";
import { Inspector } from "./components/Inspector";
import { Dock } from "./components/Dock";
import { TopBar } from "./components/TopBar";
import { ToolRail } from "./components/ToolRail";
import { CommandPalette, type Command } from "./components/CommandPalette";
import { Home } from "./components/Home";
import { SettingsScreen } from "./components/Settings";
import { AboutScreen } from "./components/About";
import { Onboarding } from "./components/Onboarding";
import { Shelf } from "./components/Shelf";
import { TabBar, type OpenTab } from "./components/TabBar";
import { PromptDialog } from "./components/PromptDialog";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { applyWindowMode, isDesktop, setAlwaysOnTop } from "./lib/window";
import { keys } from "./lib/platform";
import { copyText, imageSize, readFileAsDataUrl } from "./lib/clipboard";
import { createComment, createDrawing, createFont, createImage, createLine, createNote, createPalette, createSection, createShape, createText } from "./lib/factory";
import { extractPalette, reextract } from "./lib/palette";
import { appendImageToBoard, duplicateBoardOnDisk, listBoardsFromDisk, resolveImageSrc, slugify, uniqueBoardName } from "./lib/storage";
import { cropAdjustedSize, FULL_CROP, type Crop } from "./lib/crop";
import { alignItems, distributeItems, tidyToGrid, type AlignAxis } from "./lib/align";
import { CropEditor } from "./components/CropEditor";
import { boardTags, itemsWithTag } from "./lib/tags";
import { TagFilter } from "./components/TagFilter";
import { VersionHistory } from "./components/VersionHistory";
import { formatColor } from "./lib/color";
import { exportBoardAsHtml, exportBoardAsPdf, exportBoardAsPng, exportBoardPackage } from "./lib/export";
import { useSettings, type Settings } from "./lib/settings";
import { runBackup } from "./lib/backup";
import { loadShelfImage, removeShelfItem, startShelfWatch, stopShelfWatch, watchShelfChanges, clearShelf, setShelfMaxItems, setShelfWatchFolder, type ShelfItem } from "./lib/shelf";

const MODE_KEYS: Record<string, WindowMode> = { "1": "board", "2": "split", "3": "dock", "4": "float" };

/** A shelf capture's display name on the board, from its source. */
function shelfItemName(source: ShelfItem["source"]): string {
  switch (source) {
    case "screenshot":
      return "Screenshot";
    case "figma":
      return "Figma export";
    default:
      return "Clipboard image";
  }
}

// Browser preview (`npm run dev`) has no disk to list boards from, so it
// skips the Home screen entirely and opens its one localStorage board.
const BROWSER_PREVIEW_FOLDER = "browser-preview";

export default function App() {
  const [activeFolder, setActiveFolder] = useState<string | null>(isDesktop ? null : BROWSER_PREVIEW_FOLDER);
  // Which boards are open as tabs — distinct from `activeFolder` (which one,
  // if any, is currently shown). Going to Home (⌘0) clears `activeFolder`
  // but leaves `openTabs` alone, so the boards you had open stay open; it's
  // only a tab's own close button (or ⌘W) that removes it from this list.
  // Browser preview (no Home, no disk, exactly one possible board) never
  // touches this — it keeps opening straight into BROWSER_PREVIEW_FOLDER,
  // same as before tabs existed.
  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  // Only reachable from Settings, and not reset when it opens — so "back"
  // out of About lands on Settings again, a free two-level stack with no
  // real router.
  const [showAbout, setShowAbout] = useState(false);
  const [settings, updateSettings] = useSettings();
  // Settings → About's "Replay welcome tour" button re-shows the tour
  // without touching `settings.hasOnboarded` — only finishing or skipping
  // it (same `onFinish` either way) sets that flag, and only the very first
  // time it's ever false flips it true as a side effect of showing the
  // screen at all (see the check just below).
  const [showOnboarding, setShowOnboarding] = useState(!settings.hasOnboarded && isDesktop);

  const openBoard = useCallback((folder: string, name: string) => {
    void applyWindowMode("board");
    setOpenTabs((tabs) => (tabs.some((t) => t.folder === folder) ? tabs : [...tabs, { folder, name }]));
    setActiveFolder(folder);
  }, []);

  // "Open straight into my last board" (Settings → Appearance → "When the
  // app launches") — reuses the exact board `listBoardsFromDisk()` already
  // sorts first (most recently modified), the same one Home's own "Continue
  // where you left off" card points at, rather than inventing a second
  // "last opened" concept. Fires at most once per app session (the ref
  // guard), and only once onboarding is out of the way and nothing has
  // already been opened some other way (e.g. a quick ⌘0/click before this
  // async disk read resolves).
  const triedAutoOpenRef = useRef(false);
  useEffect(() => {
    if (!isDesktop || showOnboarding || settings.startupBehavior !== "lastBoard") return;
    if (triedAutoOpenRef.current || activeFolder !== null) return;
    triedAutoOpenRef.current = true;
    void listBoardsFromDisk().then((boards) => {
      if (boards.length > 0 && activeFolder === null) openBoard(boards[0].folder, boards[0].name);
    });
  }, [showOnboarding, settings.startupBehavior, activeFolder, openBoard]);

  // "Save As" lands you on the new copy, not back on the original — same
  // `openBoard` plumbing (BoardScreen's `key={activeFolder}` remounts a
  // fresh useBoardStore for it), just triggered from inside BoardScreen
  // itself instead of from a Home card click. The original stays open in
  // its own tab (same as any editor's "Save As" opening the copy in a new
  // tab, not replacing the one you were just looking at).
  const saveBoardAs = useCallback((newFolder: string, newName: string) => {
    void applyWindowMode("board");
    setOpenTabs((tabs) => [...tabs, { folder: newFolder, name: newName }]);
    setActiveFolder(newFolder);
  }, []);

  const selectTab = useCallback((folder: string) => {
    void applyWindowMode("board");
    setActiveFolder(folder);
  }, []);

  const closeTab = useCallback(
    (folder: string) => {
      setOpenTabs((tabs) => {
        const idx = tabs.findIndex((t) => t.folder === folder);
        if (idx === -1) return tabs;
        const next = tabs.filter((t) => t.folder !== folder);
        if (activeFolder === folder) {
          setActiveFolder(next.length === 0 ? null : next[Math.min(idx, next.length - 1)].folder);
        }
        return next;
      });
    },
    [activeFolder],
  );

  // ⌘⇧] / ⌘⇧[ — cycle to the next/previous open tab, wrapping around.
  const cycleTab = useCallback(
    (dir: 1 | -1) => {
      if (openTabs.length < 2 || activeFolder === null) return;
      const idx = openTabs.findIndex((t) => t.folder === activeFolder);
      if (idx === -1) return;
      setActiveFolder(openTabs[(idx + dir + openTabs.length) % openTabs.length].folder);
    },
    [openTabs, activeFolder],
  );

  // Keeps a tab's label in sync live when you rename the board it's showing
  // (the "Board name" field, Inspector's no-selection view) — the only place
  // a board's name can change, and only ever while it's the active tab, so
  // an inactive tab's name can never actually go stale.
  const renameTab = useCallback((folder: string, name: string) => {
    setOpenTabs((tabs) => tabs.map((t) => (t.folder === folder ? { ...t, name } : t)));
  }, []);

  const goHome = useCallback(() => {
    void applyWindowMode("board");
    setActiveFolder(null);
  }, []);

  // The Shelf's background watcher is a single app-wide on/off switch, not
  // tied to any one board — it has to keep running across Home <-> board
  // navigation (BoardScreen remounts a fresh store per board via
  // `key={activeFolder}`, which would be the wrong place for this), so it
  // lives up here instead. Off by default (DEFAULT_SETTINGS.shelfWatchEnabled
  // is false): this only ever calls startShelfWatch() because the user
  // turned the Settings toggle on, including on a previous launch.
  useEffect(() => {
    if (settings.shelfWatchEnabled) void startShelfWatch();
    else void stopShelfWatch();
  }, [settings.shelfWatchEnabled]);

  // Same "app-wide, not per-board" reasoning as above — kept in sync with
  // the Rust side any time either Settings → Shelf control changes,
  // independent of whether watching is currently on (so turning watching on
  // later picks up whatever was last configured).
  useEffect(() => {
    void setShelfMaxItems(settings.shelfMaxItems);
  }, [settings.shelfMaxItems]);
  useEffect(() => {
    void setShelfWatchFolder(settings.shelfWatchFolder);
  }, [settings.shelfWatchFolder]);

  // Checked before everything else — a fresh install has no board open and
  // no Home yet worth seeing. `onFinish` sets `hasOnboarded` (a no-op if a
  // "Replay welcome tour" visit already had it set) and closes the overlay;
  // `activeFolder` is untouched either way, so replaying the tour from an
  // open board returns to that same board, not Home.
  if (showOnboarding) {
    return (
      <Onboarding
        settings={settings}
        onUpdate={updateSettings}
        onFinish={() => {
          if (!settings.hasOnboarded) updateSettings({ hasOnboarded: true });
          setShowOnboarding(false);
        }}
      />
    );
  }

  // Settings/About are checked before Home vs. Board below, and `onBack`
  // only ever clears these two flags — `activeFolder` is left untouched, so
  // opening Settings from an open board and backing out of it lands you on
  // that same board again, not on Home. (Reaching Settings from Home already
  // worked the same way before this, since `activeFolder` was already null
  // there — this just stops gating these two screens on that.)
  if (showAbout) {
    return (
      <AboutScreen
        onBack={() => setShowAbout(false)}
        onReplayOnboarding={isDesktop ? () => setShowOnboarding(true) : undefined}
      />
    );
  }
  if (showSettings) {
    return <SettingsScreen settings={settings} onUpdate={updateSettings} onBack={() => setShowSettings(false)} onAbout={() => setShowAbout(true)} />;
  }

  if (activeFolder === null) {
    return (
      <Home
        onOpen={openBoard}
        onSettings={() => setShowSettings(true)}
        defaultSampleText={settings.defaultSampleText}
        onBoardDeleted={isDesktop ? closeTab : undefined}
      />
    );
  }

  return (
    <BoardScreen
      key={activeFolder}
      folder={activeFolder}
      settings={settings}
      onHome={isDesktop ? goHome : undefined}
      // Browser preview has no disk to save a second copy onto, and no tabs
      // at all (exactly one possible board) — same guard as onHome above.
      onSaveAs={isDesktop ? saveBoardAs : undefined}
      onOpenSettings={() => setShowSettings(true)}
      onUpdateSettings={updateSettings}
      tabs={isDesktop ? openTabs : undefined}
      onSelectTab={selectTab}
      onCloseTab={closeTab}
      onCycleTab={cycleTab}
      onNameChange={renameTab}
    />
  );
}

function BoardScreen({
  folder, onHome, onSaveAs, settings, onOpenSettings, onUpdateSettings, tabs, onSelectTab, onCloseTab, onCycleTab, onNameChange,
}: {
  folder: string;
  onHome?: () => void;
  onSaveAs?: (newFolder: string, newName: string) => void;
  settings: Settings;
  onOpenSettings: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  tabs?: OpenTab[];
  onSelectTab: (folder: string) => void;
  onCloseTab: (folder: string) => void;
  onCycleTab: (dir: 1 | -1) => void;
  onNameChange: (folder: string, name: string) => void;
}) {
  const [state, dispatch, storeMeta] = useBoardStore(folder, settings.displayName);
  const { board, selectedIds } = state;
  const [mode, setModeState] = useState<WindowMode>("board");
  const [onTop, setOnTopState] = useState(false);
  const [grayscale, setGrayscale] = useState(false);
  const [floatOpacity, setFloatOpacity] = useState(0.92);
  const [format, setFormat] = useState<ColorFormat>("hex");
  const [tool, setTool] = useState<"select" | "pan" | "pen">("select");
  const [penStyle, setPenStyle] = useState({ stroke: settings.defaultPenColor, strokeWidth: settings.defaultPenWidth });
  const [showInspector, setShowInspector] = useState(true);
  const [showShelf, setShowShelf] = useState(false);
  const [shelfItems, setShelfItems] = useState<ShelfItem[]>([]);
  const [pickingPaletteId, setPickingPaletteId] = useState<string | null>(null);
  const [attachingNoteId, setAttachingNoteId] = useState<string | null>(null);
  const [showPalette, setShowPalette] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<CanvasHandle>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1400);
  };

  useEffect(() => {
    if (!storeMeta.error) return;
    showToast(storeMeta.error);
    storeMeta.clearError();
  }, [storeMeta.error]);

  // Keeps this board's tab label in sync the moment its name changes —
  // renaming only ever happens through this board's own "Board name" field
  // while it's the active tab, so this is the one place that can go stale.
  useEffect(() => {
    if (storeMeta.loaded) onNameChange(folder, board.name);
  }, [folder, board.name, storeMeta.loaded, onNameChange]);

  // Live Shelf list — watchShelfChanges does an initial listShelfItems() call
  // itself, then updates on every "shelf-changed" event (a capture, a
  // removal, or Clear all), so the badge count and the open panel both stay
  // current with no polling needed here.
  useEffect(() => watchShelfChanges(setShelfItems), []);

  // Auto-backup (task 55): mirror ~/Moodboards to the user's backup folder a
  // few seconds after a save completes (saveStatus "saving" → "saved"), so a
  // burst of edits backs up once rather than per keystroke/drag-frame. Backup
  // is app-wide (all boards), so "a save happened anywhere" is all this needs;
  // Settings' manual "Back up now" button covers the rest. Failures don't
  // toast here — an unmounted backup folder would nag on every save; Settings'
  // own button surfaces the same error with a message.
  const backupTimer = useRef<number | undefined>(undefined);
  const prevSaveStatusRef = useRef(storeMeta.saveStatus);
  useEffect(() => {
    const prev = prevSaveStatusRef.current;
    prevSaveStatusRef.current = storeMeta.saveStatus;
    const justSaved = prev === "saving" && storeMeta.saveStatus === "saved";
    if (!justSaved || !settings.backupDir) return;
    window.clearTimeout(backupTimer.current);
    backupTimer.current = window.setTimeout(() => {
      void runBackup(settings.backupDir!)
        .then((r) => {
          if (r) onUpdateSettings({ lastBackupAt: r.backedUpAtMs });
        })
        .catch(() => {});
    }, 5000);
  }, [storeMeta.saveStatus, settings.backupDir, onUpdateSettings]);

  useEffect(() => () => window.clearTimeout(backupTimer.current), []);

  const copy = useCallback(async (text: string, label: string) => {
    showToast((await copyText(text)) ? `Copied ${label}` : "Couldn't copy");
  }, []);

  const copyColor = useCallback((hex: string) => {
    const value = formatColor(hex, format);
    void copy(value, value);
  }, [copy, format]);

  const handleExport = useCallback((result: Promise<boolean>, label: string) => {
    result
      .then((saved) => showToast(saved ? `Exported ${label}` : "Export cancelled"))
      .catch((err) => {
        console.error(`Could not export ${label}`, err);
        showToast(`Couldn't export ${label}`);
      });
  }, []);

  // What ⌘E and the command palette's "Export board" entry do — the
  // Inspector's own PNG/PDF buttons stay an explicit either/or choice,
  // unaffected by this default. Both read the Settings → Export scale too.
  const exportBoardDefault = useCallback(() => {
    if (settings.defaultExportFormat === "pdf") {
      handleExport(exportBoardAsPdf(board, folder, settings.exportScale), "board as PDF");
    } else {
      handleExport(exportBoardAsPng(board, folder, settings.exportScale), "board as PNG");
    }
  }, [board, folder, handleExport, settings.defaultExportFormat, settings.exportScale]);

  // Save As: an independent copy of this board under a name you type,
  // staying under ~/Moodboards (same as every other board, so Home's "All
  // boards" grid still lists it — a board is a folder of files, not a
  // single document a native save panel could point anywhere for). A real
  // `PromptDialog` (opened via `saveAsOpen`) replaces the earlier
  // auto-named "<name> copy" behavior — asked for directly, after "Save
  // As" first shipped with no name-entry step at all. You end up editing
  // the copy, not the original — `onSaveAs` swaps the whole app over to
  // the new folder, same as opening a different board from Home.
  const [saveAsOpen, setSaveAsOpen] = useState(false);

  // Settings → Canvas & pen's "Ask before deleting items" (off by default,
  // same instant-delete behavior as every release before this setting
  // existed — ⌘Z already undoes it). Every delete entry point (the keyboard
  // shortcut, the command palette, and every Trash2 button in the Inspector
  // and Layers panel) goes through this, not a raw "remove" dispatch, so the
  // setting applies consistently everywhere rather than only to some of them.
  const [deleteConfirmIds, setDeleteConfirmIds] = useState<string[] | null>(null);

  const requestDelete = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      if (settings.confirmDeleteItems) setDeleteConfirmIds(ids);
      else dispatch({ type: "remove", ids });
    },
    [settings.confirmDeleteItems, dispatch],
  );

  const handleSaveAs = useCallback(() => {
    if (onSaveAs) setSaveAsOpen(true);
  }, [onSaveAs]);

  const confirmSaveAs = useCallback(
    async (typedName: string) => {
      if (!onSaveAs) return;
      try {
        const existing = await listBoardsFromDisk();
        const newName = uniqueBoardName(existing.map((b) => b.folder), typedName);
        const newFolder = await duplicateBoardOnDisk(folder, slugify(newName), newName);
        setSaveAsOpen(false);
        showToast(`Saved as "${newName}"`);
        onSaveAs(newFolder, newName);
      } catch (err) {
        console.error("Could not save a copy of this board", err);
        showToast("Couldn't save a copy");
      }
    },
    [folder, onSaveAs],
  );

  const toggleEyedropper = useCallback((paletteId: string) => {
    setPickingPaletteId((cur) => (cur === paletteId ? null : paletteId));
  }, []);

  const toggleAttach = useCallback((noteId: string) => {
    setAttachingNoteId((cur) => (cur === noteId ? null : noteId));
  }, []);

  const handleAttachPick = useCallback(
    (targetId: string | null) => {
      setAttachingNoteId((current) => {
        if (current && targetId && targetId !== current) {
          dispatch({ type: "update", id: current, patch: { attachedTo: targetId } });
        }
        return null;
      });
    },
    [dispatch],
  );

  // The direct alternative to arm-then-click: drag a note's own attach
  // handle onto a target and release, no arming step needed.
  const handleAttachDrop = useCallback(
    (noteId: string, targetId: string) => dispatch({ type: "update", id: noteId, patch: { attachedTo: targetId } }),
    [dispatch],
  );

  const handlePick = useCallback(
    (hex: string | null) => {
      setPickingPaletteId((currentId) => {
        if (!currentId) return null;
        if (!hex) {
          showToast("Couldn't read that color");
          return null;
        }
        const palette = board.items.find((i) => i.id === currentId);
        if (palette && palette.type === "palette") {
          dispatch({ type: "update", id: currentId, patch: { swatches: [...palette.swatches, { hex, locked: false }] } });
          showToast(`Added ${hex}`);
        }
        return null;
      });
    },
    [board.items, dispatch],
  );

  const setMode = (m: WindowMode) => {
    setModeState(m);
    setOnTopState(m === "dock" || m === "float");
    void applyWindowMode(m);
    dispatch({ type: "setLastMode", mode: m });
  };

  const setOnTop = (v: boolean) => {
    setOnTopState(v);
    void setAlwaysOnTop(v);
  };

  // Settings → Appearance's "Remember each board's last window mode" (off by
  // default — every board opens in Board mode, same as every release before
  // this setting existed; `Board.lastMode` has been recorded since task 2,
  // but nothing acted on it until now). `mode` above always starts at "board"
  // (the desktop app's `openBoard` already puts the *window* in Board-sized
  // geometry before this component even mounts, so there's nothing earlier
  // to hook into) — once the real board data has loaded, this switches to
  // its recorded last mode, through the same `setMode` every other mode
  // switch uses, so the window itself actually resizes/repositions to match.
  const restoredModeRef = useRef(false);
  useEffect(() => {
    if (restoredModeRef.current || !storeMeta.loaded) return;
    restoredModeRef.current = true;
    if (settings.rememberLastMode && board.lastMode && board.lastMode !== "board") {
      setMode(board.lastMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeMeta.loaded]);

  // ⌃⌥M from anywhere (registered once in Rust, src-tauri/src/lib.rs, since
  // it has to work even while this app isn't focused): switch into Float and
  // show the window if it isn't already Float, otherwise toggle it
  // show/hidden. Registered exactly once (not re-subscribed on every `mode`
  // change) and reads the latest mode via a ref instead — re-subscribing on
  // `[mode]` raced the cleanup against `listen()`'s own async resolution:
  // if the old listener hadn't finished registering yet when `mode` changed,
  // its cleanup ran against `undefined` and never unregistered it, leaving a
  // stale listener (with a stale `mode`) alongside the fresh one. Both fired
  // on the next press and fought each other — show-from-the-stale-listener
  // could win the race against hide-from-the-fresh-one, which is exactly why
  // a second press looked like it did nothing.
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // Whether the Float window is currently parked off-screen (see below).
  // Not component state on purpose: toggling it must never trigger a
  // re-render, or the next press's effect closure could read a stale value.
  const floatParkedRef = useRef(false);

  useEffect(() => {
    if (!isDesktop) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      const { getCurrentWindow, LogicalPosition } = await import("@tauri-apps/api/window");
      const fn = await listen("toggle-float", async () => {
        try {
          const win = getCurrentWindow();
          if (modeRef.current !== "float") {
            setMode("float");
            floatParkedRef.current = false;
            await win.setFocus();
            return;
          }
          // Not hide()/minimize(): hide() + show() took the whole app down
          // silently on a real test (no panic, no crash dialog — an
          // AppKit-level issue specific to a borderless + always-on-top
          // window, which Float mode is both); minimize() turned out to be
          // a silent no-op, since macOS ties miniaturizing to the standard
          // title bar this window doesn't have (`decorations: false`).
          // Parking it off-screen only needs `setPosition`, already relied
          // on everywhere else in this file (`applyWindowMode`), so it
          // can't hit either of those native-state edge cases.
          if (floatParkedRef.current) {
            await applyWindowMode("float");
            await win.setFocus();
            floatParkedRef.current = false;
          } else {
            await win.setPosition(new LogicalPosition(-100000, -100000));
            floatParkedRef.current = true;
          }
        } catch (err) {
          console.error("Could not toggle the Float window", err);
        }
      });
      if (cancelled) {
        fn(); // this effect already cleaned up before listen() resolved — unregister right away
      } else {
        unlisten = fn;
      }
    })();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  // The native File menu (macOS menu bar, lib.rs — task 48): Rust's job is
  // only "which item was clicked," same division of labor as the global
  // ⌃⌥M shortcut above — the actual behavior is decided here, in plain
  // React state/callbacks that already exist for each of these as a
  // keyboard shortcut. Only mounted while a board is open, so choosing any
  // of these from the menu while on the Home screen (where BoardScreen
  // isn't mounted at all) is a silent no-op, same as ⌃⌥M already is there.
  useEffect(() => {
    if (!isDesktop) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      const fn = await listen<string>("menu-action", (event) => {
        switch (event.payload) {
          case "open":
            onHome?.();
            break;
          case "save-as":
            if (onSaveAs) void handleSaveAs();
            break;
          case "save-all":
            storeMeta.flushSave();
            break;
        }
      });
      if (cancelled) fn();
      else unlisten = fn;
    })();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [onHome, onSaveAs]);

  /**
   * Where a new item goes: the centre of the visible canvas in board units,
   * cascaded so several new items don't land exactly on top of each other.
   */
  const viewCenter = () => {
    const { x, y, zoom } = board.view;
    const w = window.innerWidth - 300, h = window.innerHeight - 48;
    const step = (board.items.length % 8) * 36;
    return { x: (w / 2 - x) / zoom - 240 + step, y: (h / 2 - y) / zoom - 160 + step };
  };

  const addImages = async (files: File[], at = viewCenter()) => {
    let offset = 0;
    for (const file of files) {
      const src = await readFileAsDataUrl(file);
      const item = createImage(at.x + offset, at.y + offset, src, file.name, await imageSize(src));
      dispatch({ type: "add", item, select: true });
      offset += 32;
    }
  };

  // Clicking a Shelf tile is a one-shot transfer, not a copy: it lands on the
  // board (as a data: URL, same as any pasted/dropped image — only written
  // to the board's own images/ folder on next save) and is deleted from
  // ~/Moodboards/.shelf/ in the same step, same as picking something up off
  // a literal shelf.
  const addShelfItem = async (item: ShelfItem) => {
    const src = await loadShelfImage(item.filename);
    if (!src) return showToast("Couldn't load that image");
    const { x, y } = viewCenter();
    const created = createImage(x, y, src, shelfItemName(item.source), await imageSize(src));
    if (item.sourceUrl) created.sourceUrl = item.sourceUrl;
    dispatch({ type: "add", item: created, select: true });
    void removeShelfItem(item.id);
  };

  // Milanote-style target-board picker (task 46): sends a shelf capture
  // straight into a board that isn't the one currently open, without
  // switching tabs first — see lib/storage.ts's appendImageToBoard, which
  // writes directly to that board's own board.json on disk.
  const sendShelfItemToBoard = async (item: ShelfItem, targetFolder: string, boardName: string) => {
    const src = await loadShelfImage(item.filename);
    if (!src) return showToast("Couldn't load that image");
    try {
      await appendImageToBoard(targetFolder, src, shelfItemName(item.source), item.sourceUrl);
      void removeShelfItem(item.id);
      showToast(`Added to "${boardName}"`);
    } catch {
      showToast("Couldn't send that image");
    }
  };

  const add = (type: "note" | "palette" | "font" | "section" | "shape" | "line" | "text" | "comment") => {
    const { x, y } = viewCenter();
    const item =
      type === "note"
        ? createNote(x, y, "", settings.defaultNoteColor ?? undefined)
        : type === "palette"
          ? createPalette(x, y)
          : type === "font"
            ? createFont(x, y, "Fraunces", settings.defaultFontRole, settings.defaultFontWeight)
            : type === "section"
              ? createSection(x, y)
              : type === "shape"
                ? createShape(x, y)
                : type === "line"
                  ? createLine(x, y)
                  : type === "comment"
                    ? createComment(x, y)
                    : createText(x, y);
    dispatch({ type: "add", item, select: true });
  };

  // A finished pen stroke — Canvas.tsx hands back its bounding box plus
  // points already normalized to that box (see DrawingItem in types.ts).
  const handleDraw = useCallback(
    (x: number, y: number, w: number, h: number, points: { x: number; y: number }[]) =>
      dispatch({
        type: "add",
        item: { ...createDrawing(x, y, w, h, points), stroke: penStyle.stroke, strokeWidth: penStyle.strokeWidth },
        select: true,
      }),
    [dispatch, penStyle],
  );

  // Extraction shrinks to 64x64 anyway (see palette.ts), so a thumbnail is
  // already more resolution than it needs — no reason to fetch an unresolved
  // lazy image's full original just to immediately downscale it again. Only
  // falls back to resolving the real thing when there's no thumbnail yet
  // (a legacy board mid-backfill, or a same-session paste before one exists).
  const paletteSampleSrc = async (image: ImageItem): Promise<string | null> =>
    image.thumbSrc ?? resolveImageSrc(folder, image);

  const extractFromImage = async (imageId: string) => {
    const image = board.items.find((i) => i.id === imageId);
    if (!image || image.type !== "image") return;
    try {
      const src = await paletteSampleSrc(image);
      if (!src) throw new Error("no readable source");
      const swatches = await extractPalette(src, 5);
      const name = `Palette · ${image.name.replace(/\.[a-z]+$/i, "")}`;
      dispatch({ type: "add", item: createPalette(image.x + image.w + 24, image.y, swatches, image.id, name), select: true });
    } catch {
      showToast("Couldn't read colors from this image");
    }
  };

  const reextractPalette = async (palette: PaletteItem) => {
    const image = board.items.find((i) => i.id === palette.sourceId);
    if (!image || image.type !== "image") return showToast("The source image was deleted");
    const src = await paletteSampleSrc(image);
    if (!src) return showToast("Couldn't read colors from this image");
    dispatch({ type: "update", id: palette.id, patch: { swatches: await reextract(src, palette.swatches) } });
  };

  // Non-destructive image crop (PureRef-style). The editor needs the real
  // original, not a thumbnail, so the user can crop precisely — unlike
  // palette extraction, which shrinks to 64x64 anyway and happily takes the
  // thumbnail (see paletteSampleSrc above).
  const [cropEditor, setCropEditor] = useState<{ imageId: string; src: string } | null>(null);
  const openCropEditor = async (imageId: string) => {
    const image = board.items.find((i) => i.id === imageId);
    if (!image || image.type !== "image") return;
    const src = await resolveImageSrc(folder, image);
    if (!src) return showToast("Couldn't read this image");
    setCropEditor({ imageId, src });
  };
  const commitCrop = (crop: Crop, naturalW: number, naturalH: number) => {
    if (!cropEditor) return;
    const image = board.items.find((i) => i.id === cropEditor.imageId);
    setCropEditor(null);
    if (!image || image.type !== "image") return;
    const { w, h } = cropAdjustedSize(crop, naturalW, naturalH, image.w);
    dispatch({ type: "update", id: image.id, patch: { crop, w, h } });
  };
  // The Inspector's one-click "Reset crop" (bypassing the editor) — found,
  // while auditing for bugs, to only ever clear `crop` and leave the box at
  // whatever size the crop itself had left it. Since cropImageStyle assumes
  // the box's aspect already matches the crop rectangle's (enforced at
  // commit, never on reset), the "un-cropped" image then renders through
  // plain object-fit: cover into that still-cropped-shaped box — i.e. still
  // visibly cropped, just to a different, arbitrary sub-rectangle, which is
  // the opposite of what "reset" promises. Mirrors the editor's own
  // Reset+Done flow (resetCrop below computes the same cropAdjustedSize a
  // full-image crop would, just without opening the modal for it).
  const resetCrop = async (imageId: string) => {
    const image = board.items.find((i) => i.id === imageId);
    if (!image || image.type !== "image") return;
    const src = await resolveImageSrc(folder, image);
    if (!src) return showToast("Couldn't read this image");
    const natural = await new Promise<{ w: number; h: number } | null>((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve({ w: probe.naturalWidth, h: probe.naturalHeight });
      probe.onerror = () => resolve(null);
      probe.src = src;
    });
    if (!natural) return showToast("Couldn't read this image");
    const { w, h } = cropAdjustedSize(FULL_CROP, natural.w, natural.h, image.w);
    dispatch({ type: "update", id: image.id, patch: { crop: undefined, w, h } });
  };

  // Version history (task 52) — desktop-only, same guard as "Save as…"/
  // Package export, since it reads/writes a <folder>/snapshots/ directory
  // under ~/Moodboards that the browser preview has no disk access to.
  const [showVersionHistory, setShowVersionHistory] = useState(false);

  // "Find by tag" (Eagle-style): lists every tag on the board; picking one
  // selects the matching items, reusing the existing selection/zoom-to
  // -selection machinery rather than a separate filtered-view concept.
  const [showTagFilter, setShowTagFilter] = useState(false);
  const tags = boardTags(board.items);
  const pickTag = (tag: string) => {
    dispatch({ type: "select", ids: itemsWithTag(board.items, tag) });
    setShowTagFilter(false);
  };

  // Clicking a Recent-activity row (ActivityPanel, task 58) jumps straight
  // to whichever of its items are still on the board — unlike pickTag
  // above, this also zooms in, since the point of clicking a specific past
  // change is to go look at it, not just to browse a list of many matches.
  // Uses zoomToItems (not zoomToSelection) specifically because this fires
  // a fresh "select" in the same gesture — state.selectedIds wouldn't have
  // updated yet by the time the zoom call runs, so zoomToSelection would
  // zoom to whatever was selected *before* this click, not the new ids.
  const jumpToActivity = (ids: string[]) => {
    dispatch({ type: "select", ids });
    canvasRef.current?.zoomToItems(ids);
  };

  // Paste images, image links or plain text (as a note).
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (files.length) { e.preventDefault(); return addImages(files); }
      const text = e.clipboardData?.getData("text/plain")?.trim();
      if (!text) return;
      e.preventDefault();
      const c = viewCenter();
      if (/^https?:\/\/\S+\.(png|jpe?g|gif|webp|avif)(\?\S*)?$/i.test(text)) {
        dispatch({ type: "add", item: createImage(c.x, c.y, text, text.split("/").pop() ?? "image", await imageSize(text)), select: true });
      } else {
        dispatch({ type: "add", item: createNote(c.x, c.y, text, settings.defaultNoteColor ?? undefined), select: true });
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The delete-confirm dialog focuses its Cancel *button*, not a text
      // field, so the input/textarea guard just below wouldn't catch it —
      // without this, Escape (or any other shortcut key) would fire both the
      // dialog's own handler and this one (e.g. also clearing the canvas
      // selection) at the same time.
      if (deleteConfirmIds) return;
      const t = e.target as HTMLElement | null;
      if (t && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable)) return;
      if ((e.metaKey || e.ctrlKey) && MODE_KEYS[e.key]) { e.preventDefault(); return setMode(MODE_KEYS[e.key]); }
      if ((e.metaKey || e.ctrlKey) && e.key === "0" && onHome) { e.preventDefault(); return onHome(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        return dispatch({ type: e.shiftKey ? "redo" : "undo" });
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        return exportBoardDefault();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        return setShowInspector((v) => !v);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "s" && onSaveAs) {
        e.preventDefault();
        return void handleSaveAs();
      }
      // Plain ⌘S — "Save All" in the File menu (task 48). There's only
      // ever one board mounted at a time (see store.ts's flushSave), so
      // this just flushes this board's pending autosave right now instead
      // of waiting out its debounce.
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        return storeMeta.flushSave();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        return setShowPalette(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        return setShowTagFilter(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "g" && selectedIds.length > 1) {
        e.preventDefault();
        return dispatch({ type: e.shiftKey ? "ungroup" : "group", ids: selectedIds });
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === "]" || e.key === "}")) {
        e.preventDefault();
        return onCycleTab(1);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === "[" || e.key === "{")) {
        e.preventDefault();
        return onCycleTab(-1);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "w" && tabs) {
        e.preventDefault();
        return onCloseTab(folder);
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.shiftKey && k === "1") return canvasRef.current?.zoomToFit();
      if (e.shiftKey && k === "2") return canvasRef.current?.zoomToSelection();
      if (k === "n") add("note");
      else if (k === "p") add("palette");
      else if (k === "f") add("font");
      else if (k === "s") add("section");
      else if (k === "r") add("shape");
      else if (k === "t") add("text");
      else if (k === "/") add("line");
      else if (k === "m") add("comment");
      else if (k === "v") setTool("select");
      else if (k === "h") setTool("pan");
      else if (k === "d") setTool("pen");
      else if (k === "g") setGrayscale((g) => !g);
      else if (k === "c") setShowShelf((v) => !v);
      else if (k === "l" && selectedIds.length) dispatch({ type: "toggleLock", ids: selectedIds });
      else if (k === "i") {
        const sel = board.items.filter((it) => selectedIds.includes(it.id));
        if (sel.length === 1 && sel[0].type === "palette") toggleEyedropper(sel[0].id);
      } else if (k === "a") {
        const sel = board.items.filter((it) => selectedIds.includes(it.id));
        if (sel.length === 1 && sel[0].type === "note") toggleAttach(sel[0].id);
      } else if (k === "escape") {
        if (pickingPaletteId) setPickingPaletteId(null);
        else if (attachingNoteId) setAttachingNoteId(null);
        else dispatch({ type: "select", ids: [] });
      } else if ((k === "backspace" || k === "delete") && selectedIds.length) requestDelete(selectedIds);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const selected = board.items.filter((i) => selectedIds.includes(i.id));
  const compact = mode === "dock" || mode === "float";
  const soloPalette = selected.length === 1 && selected[0].type === "palette" ? selected[0] : null;
  const soloNote = selected.length === 1 && selected[0].type === "note" ? selected[0] : null;

  // Built fresh each render the palette is open for — cheap (a few dozen
  // small objects), and avoids tracking a dependency list for every piece of
  // state a command's label or availability depends on.
  const commands: Command[] = [
    { id: "add-section", label: "Add section", hint: "S", run: () => add("section") },
    { id: "add-note", label: "Add note", hint: "N", run: () => add("note") },
    { id: "add-palette", label: "Add palette", hint: "P", run: () => add("palette") },
    { id: "add-font", label: "Add font", hint: "F", run: () => add("font") },
    { id: "add-shape", label: "Add rectangle", hint: "R", run: () => add("shape") },
    { id: "add-line", label: "Add line", hint: "/", run: () => add("line") },
    { id: "add-text", label: "Add text label", hint: "T", run: () => add("text") },
    { id: "add-comment", label: "Add comment", hint: "M", run: () => add("comment") },
    { id: "import-images", label: "Import images…", run: () => fileInputRef.current?.click() },
    { id: "tool-select", label: "Select tool", hint: "V", run: () => setTool("select") },
    { id: "tool-pan", label: "Pan tool", hint: "H", run: () => setTool("pan") },
    { id: "tool-pen", label: "Pen tool (freehand draw)", hint: "D", run: () => setTool("pen") },
    { id: "toggle-grayscale", label: grayscale ? "Turn off grayscale" : "Turn on grayscale", hint: "G", run: () => setGrayscale((g) => !g) },
    { id: "zoom-to-fit", label: "Zoom to fit board", hint: "⇧1", run: () => canvasRef.current?.zoomToFit() },
    ...(tags.length ? [{ id: "find-by-tag", label: "Find by tag…", hint: "⌘⇧F", run: () => setShowTagFilter(true) }] : []),
    { id: "toggle-shelf", label: showShelf ? "Hide shelf" : "Show shelf", hint: "C", run: () => setShowShelf((v) => !v) },
    { id: "undo", label: "Undo", hint: "⌘Z", run: () => dispatch({ type: "undo" }) },
    { id: "redo", label: "Redo", hint: "⌘⇧Z", run: () => dispatch({ type: "redo" }) },
    { id: "export-board", label: `Export board as ${settings.defaultExportFormat.toUpperCase()}`, hint: "⌘E", run: exportBoardDefault },
    {
      id: "export-board-html",
      label: "Export board as a read-only HTML view…",
      run: () => handleExport(exportBoardAsHtml(board, folder), "board as a read-only HTML view"),
    },
    {
      id: "export-board-package",
      label: "Export board package (.zip)…",
      run: () => handleExport(exportBoardPackage(folder, board.name, storeMeta.flushSave), "board package"),
    },
    ...(isDesktop ? [{ id: "version-history", label: "Version history…", run: () => setShowVersionHistory(true) }] : []),
    { id: "toggle-inspector", label: showInspector ? "Hide panel" : "Show panel", hint: "⌘\\", run: () => setShowInspector((v) => !v) },
    { id: "mode-board", label: "Switch to Board mode", hint: "⌘1", run: () => setMode("board") },
    { id: "mode-split", label: "Switch to Split mode", hint: "⌘2", run: () => setMode("split") },
    { id: "mode-dock", label: "Switch to Dock mode", hint: "⌘3", run: () => setMode("dock") },
    { id: "mode-float", label: "Switch to Float mode", hint: "⌘4", run: () => setMode("float") },
    { id: "toggle-on-top", label: onTop ? "Turn off always on top" : "Turn on always on top", run: () => setOnTop(!onTop) },
  ];
  if (onHome) commands.push({ id: "home", label: "Back to boards", hint: "⌘0", run: onHome });
  if (onSaveAs) commands.push({ id: "save-as", label: "Save board as…", hint: "⌘⇧S", run: () => void handleSaveAs() });
  commands.push({ id: "save-all", label: "Save all", hint: "⌘S", run: () => storeMeta.flushSave() });
  if (tabs && tabs.length > 1) {
    commands.push({ id: "next-tab", label: "Next tab", hint: "⌘⇧]", run: () => onCycleTab(1) });
    commands.push({ id: "prev-tab", label: "Previous tab", hint: "⌘⇧[", run: () => onCycleTab(-1) });
  }
  if (tabs) commands.push({ id: "close-tab", label: "Close this tab", hint: "⌘W", run: () => onCloseTab(folder) });
  commands.push({ id: "settings", label: "Settings", run: onOpenSettings });
  if (selectedIds.length > 1) {
    const isGroup = selected.every((i) => i.groupId && i.groupId === selected[0].groupId);
    commands.push(
      isGroup
        ? { id: "ungroup", label: "Ungroup selection", hint: "⌘⇧G", run: () => dispatch({ type: "ungroup", ids: selectedIds }) }
        : { id: "group", label: "Group selection", hint: "⌘G", run: () => dispatch({ type: "group", ids: selectedIds }) },
    );
  }
  if (selectedIds.length) {
    const allLocked = selected.every((i) => i.locked);
    commands.push({ id: "toggle-lock", label: allLocked ? "Unlock selection" : "Lock selection", hint: "L", run: () => dispatch({ type: "toggleLock", ids: selectedIds }) });
    commands.push({ id: "delete", label: "Delete selection", hint: "⌫", run: () => requestDelete(selectedIds) });
    commands.push({ id: "zoom-to-selection", label: "Zoom to selection", hint: "⇧2", run: () => canvasRef.current?.zoomToSelection() });
  }
  // Align/distribute/tidy (task 41) already live as buttons in the
  // Inspector's multi-select panel; these are the same functions, just also
  // reachable without opening that panel — same gating each one's button
  // there already uses (2+ selected for align, 3+ for distribute/tidy,
  // since a "middle" to redistribute needs at least one item between two
  // ends). No new keyboard shortcuts: six align directions plus three more
  // don't have obvious single-letter keys to claim, and the palette already
  // closes the real gap (these were only ever one click away in the
  // Inspector, never in the command palette at all).
  if (selectedIds.length > 1) {
    const runArrange = (patches: ReturnType<typeof alignItems>) => {
      if (patches.length) dispatch({ type: "arrange", patches });
    };
    const ALIGN_OPTIONS: { id: string; label: string; axis: AlignAxis }[] = [
      { id: "align-left", label: "Align left", axis: "left" },
      { id: "align-hcenter", label: "Align center", axis: "hcenter" },
      { id: "align-right", label: "Align right", axis: "right" },
      { id: "align-top", label: "Align top", axis: "top" },
      { id: "align-vcenter", label: "Align middle", axis: "vcenter" },
      { id: "align-bottom", label: "Align bottom", axis: "bottom" },
    ];
    for (const { id, label, axis } of ALIGN_OPTIONS) {
      commands.push({ id, label, run: () => runArrange(alignItems(board.items, selectedIds, axis)) });
    }
    if (selectedIds.length > 2) {
      commands.push({ id: "distribute-h", label: "Distribute horizontally", run: () => runArrange(distributeItems(board.items, selectedIds, "horizontal")) });
      commands.push({ id: "distribute-v", label: "Distribute vertically", run: () => runArrange(distributeItems(board.items, selectedIds, "vertical")) });
      commands.push({ id: "tidy-grid", label: "Tidy to grid", run: () => runArrange(tidyToGrid(board.items, selectedIds)) });
    }
  }
  if (soloPalette) {
    commands.push({
      id: "eyedropper",
      label: pickingPaletteId === soloPalette.id ? "Cancel eyedropper" : "Eyedropper: pick a color",
      hint: "I",
      run: () => toggleEyedropper(soloPalette.id),
    });
  }
  if (soloNote) {
    commands.push({
      id: "attach",
      label: attachingNoteId === soloNote.id ? "Cancel attach" : "Attach note to item",
      hint: "A",
      run: () => toggleAttach(soloNote.id),
    });
  }

  if (!storeMeta.loaded) {
    return (
      <div className="app-loading" role="status">
        Loading your board…
      </div>
    );
  }

  return (
    <div
      className={`app mode-${mode}`}
      // rgb(250,250,250) is --bg (#fafafa) spelled out: CSS vars can't be
      // unpacked into rgba() channels, so this one value is kept in sync by
      // hand with styles.css. Only Float goes translucent; every other mode
      // keeps the plain opaque `.app` background from the CSS rule.
      style={mode === "float" ? { background: `rgba(250, 250, 250, ${floatOpacity})` } : undefined}
    >
      {tabs && !compact && (
        <TabBar tabs={tabs} activeFolder={folder} onSelect={onSelectTab} onClose={onCloseTab} onHome={onHome ?? (() => {})} />
      )}
      <TopBar
        boardName={board.name}
        mode={mode}
        setMode={setMode}
        onTop={onTop}
        setOnTop={setOnTop}
        zoom={board.view.zoom}
        onHome={onHome}
        showInspector={showInspector}
        setShowInspector={setShowInspector}
        saveStatus={storeMeta.saveStatus}
        onOpenSettings={onOpenSettings}
      />
      {compact ? (
        <Dock
          board={board}
          dispatch={dispatch}
          compact={mode === "float"}
          onCopyColor={copyColor}
          opacity={floatOpacity}
          setOpacity={setFloatOpacity}
        />
      ) : (
        <main className={`workspace${settings.panelLayout === "docked" ? " docked" : ""}`}>
          <ToolRail
            tool={tool}
            setTool={setTool}
            onAdd={add}
            onImport={(files) => void addImages(files)}
            grayscale={grayscale}
            setGrayscale={setGrayscale}
            canEyedrop={soloPalette !== null}
            eyedropperActive={pickingPaletteId !== null && pickingPaletteId === soloPalette?.id}
            onToggleEyedropper={() => soloPalette && toggleEyedropper(soloPalette.id)}
            shelf={isDesktop ? { open: showShelf, count: shelfItems.length, onToggle: () => setShowShelf((v) => !v) } : undefined}
          />
          <Canvas
            ref={canvasRef}
            insets={
              settings.panelLayout === "floating"
                ? { left: 58, right: mode === "board" && showInspector ? 314 : 0 }
                : { left: 0, right: 0 }
            }
            state={state}
            dispatch={dispatch}
            grayscale={grayscale}
            tool={tool}
            onCopyColor={copyColor}
            onDropFiles={(f, at) => void addImages(f, at)}
            picking={pickingPaletteId !== null}
            onPick={handlePick}
            attachPicking={attachingNoteId !== null}
            onAttachPick={handleAttachPick}
            onAttachDrop={handleAttachDrop}
            onDraw={handleDraw}
            onNeedFullImage={storeMeta.resolveFullImage}
            penStyle={penStyle}
            grid={{ enabled: settings.gridEnabled, size: settings.gridSize }}
          />
          {mode === "board" && showInspector && (
            <Inspector
              board={board}
              folder={folder}
              selected={selected}
              dispatch={dispatch}
              format={format}
              setFormat={setFormat}
              onCopy={(text, label) => void copy(text, label)}
              onExtractPalette={(id) => void extractFromImage(id)}
              onCropImage={(id) => void openCropEditor(id)}
              onResetCrop={(id) => void resetCrop(id)}
              onReextract={(p) => void reextractPalette(p)}
              onExport={handleExport}
              flushSave={storeMeta.flushSave}
              pickingPaletteId={pickingPaletteId}
              onToggleEyedropper={toggleEyedropper}
              attachingNoteId={attachingNoteId}
              onToggleAttach={toggleAttach}
              tool={tool}
              penStyle={penStyle}
              onChangePenStyle={(patch) => setPenStyle((s) => ({ ...s, ...patch }))}
              onSaveAs={onSaveAs && (() => void handleSaveAs())}
              onShowVersionHistory={isDesktop ? () => setShowVersionHistory(true) : undefined}
              exportScale={settings.exportScale}
              onRequestDelete={requestDelete}
              onJumpToItems={jumpToActivity}
            />
          )}
          {showShelf && (
            <Shelf
              items={shelfItems}
              currentFolder={folder}
              onAdd={(item) => void addShelfItem(item)}
              onSendToBoard={(item, targetFolder, boardName) => void sendShelfItemToBoard(item, targetFolder, boardName)}
              onRemove={(id) => void removeShelfItem(id)}
              onClearAll={() => void clearShelf()}
              onClose={() => setShowShelf(false)}
            />
          )}
        </main>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void addImages(files);
        }}
      />
      {showPalette && <CommandPalette commands={commands} onClose={() => setShowPalette(false)} />}
      {saveAsOpen && (
        <PromptDialog
          title="Save board as"
          label="Name"
          defaultValue={`${board.name} copy`}
          confirmLabel="Save"
          onConfirm={(name) => void confirmSaveAs(name)}
          onCancel={() => setSaveAsOpen(false)}
        />
      )}
      {deleteConfirmIds && (
        <ConfirmDialog
          title="Delete selection"
          message={`Delete ${deleteConfirmIds.length} item${deleteConfirmIds.length > 1 ? "s" : ""}? ${keys("You can undo this with ⌘Z.")}`}
          confirmLabel="Delete"
          danger
          onConfirm={() => {
            dispatch({ type: "remove", ids: deleteConfirmIds });
            setDeleteConfirmIds(null);
          }}
          onCancel={() => setDeleteConfirmIds(null)}
        />
      )}
      {cropEditor && (
        <CropEditor
          src={cropEditor.src}
          initialCrop={(board.items.find((i) => i.id === cropEditor.imageId) as ImageItem | undefined)?.crop}
          onCommit={commitCrop}
          onCancel={() => setCropEditor(null)}
        />
      )}
      {showTagFilter && <TagFilter tags={tags} onPick={pickTag} onCancel={() => setShowTagFilter(false)} />}
      {showVersionHistory && (
        <VersionHistory folder={folder} flushSave={storeMeta.flushSave} dispatch={dispatch} onClose={() => setShowVersionHistory(false)} />
      )}
    </div>
  );
}
