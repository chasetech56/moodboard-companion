import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  GripVertical,
  Images,
  Info,
  Keyboard,
  Palette as PaletteIcon,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import type { FontRole } from "../types";
import { DEFAULT_SETTINGS, type ExportFormat, type PanelLayout, type Settings, type Theme } from "../lib/settings";
import { getBoardsDir, revealBoardsDir } from "../lib/storage";
import { revealPath, runBackup } from "../lib/backup";
import { chooseFolder } from "../lib/shelf";
import { BOOKMARKLET_CODE, bookmarkletHref } from "../lib/bookmarklet";
import { isDesktop } from "../lib/window";
import { keys, REVEAL_LABEL, SCREENSHOT_HINT, THIS_COMPUTER } from "../lib/platform";
import { ColorField } from "./ColorField";

type Props = {
  settings: Settings;
  onUpdate: (patch: Partial<Settings>) => void;
  onBack: () => void;
  onAbout: () => void;
};

type SectionId = "appearance" | "canvas" | "newBoard" | "export" | "shelf" | "storage" | "shortcuts" | "about" | "reset";

const SECTIONS: { id: SectionId; label: string; subtitle: string; icon: LucideIcon; desktopOnly?: boolean }[] = [
  { id: "appearance", label: "Appearance", subtitle: "How the app's own chrome looks — board colors are never affected.", icon: PaletteIcon },
  { id: "canvas", label: "Canvas & pen", subtitle: "Defaults for the canvas grid and the Pen tool.", icon: Grid3x3 },
  { id: "newBoard", label: "New board", subtitle: "What a brand-new board starts with.", icon: FilePlus2 },
  { id: "export", label: "Export", subtitle: keys("Defaults for ⌘E and the command palette's Export command."), icon: Download },
  { id: "shelf", label: "Shelf", subtitle: "Background capture of images you copy or screenshot.", icon: Images, desktopOnly: true },
  { id: "storage", label: "Storage", subtitle: "Where your boards live on disk.", icon: FolderOpen, desktopOnly: true },
  { id: "shortcuts", label: "Shortcuts", subtitle: "Every keyboard shortcut in the app.", icon: Keyboard },
  { id: "about", label: "About", subtitle: "Version, and the open-source libraries this app is built with.", icon: Info },
  { id: "reset", label: "Reset", subtitle: "Start over from the factory defaults.", icon: RotateCcw },
];

const THEMES: { id: Theme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

const ACCENT_PRESETS = ["#2F6FED", "#7C3AED", "#E0457B", "#E0862D", "#1B9C6E", "#0EA5B7"];

const PANEL_LAYOUTS: { id: PanelLayout; label: string }[] = [
  { id: "floating", label: "Floating" },
  { id: "docked", label: "Docked" },
];

/** One labeled row of a settings page: a title+description on the left and
 *  its control on the right, like macOS System Settings — `stacked` switches
 *  to a full-width vertical layout instead, for a control too wide to share
 *  a line with its description (the Theme tiles, a long explanation plus a
 *  checkbox, a file path). Omit `title` for a row that's just one sentence
 *  plus a single action button (About, Reset) — the page's own heading and
 *  subtitle already say what it's for. */
function SettingsRow({ title, description, stacked, children }: { title?: string; description?: ReactNode; stacked?: boolean; children: ReactNode }) {
  return (
    <div className={`settings-row${stacked ? " stacked" : ""}`}>
      {(title || description) && (
        <div className="settings-row-head">
          {title && <h2>{title}</h2>}
          {description && <p>{description}</p>}
        </div>
      )}
      <div className="settings-row-control">{children}</div>
    </div>
  );
}

function SettingsPage({ id, children }: { id: SectionId; children: ReactNode }) {
  const section = SECTIONS.find((s) => s.id === id)!;
  return (
    <section aria-label={section.label}>
      <h1 className="settings-section-title">{section.label}</h1>
      <p className="settings-page-sub">{section.subtitle}</p>
      {children}
    </section>
  );
}

/** A small two-tone mockup of the app's own chrome, so Theme reads as a real
 *  preview (per-theme colors) rather than a plain text label — "System"
 *  shows both halves at once since that's literally what it does. */
function ThemePreview({ id }: { id: Theme }) {
  if (id === "system") {
    return (
      <div className="theme-preview theme-preview-split">
        <ThemePane tone="light" />
        <ThemePane tone="dark" />
      </div>
    );
  }
  return (
    <div className="theme-preview">
      <ThemePane tone={id} />
    </div>
  );
}

function ThemePane({ tone }: { tone: "light" | "dark" }) {
  return (
    <div className={`theme-pane theme-pane-${tone}`}>
      <span className="theme-pane-line" />
      <span className="theme-pane-line short" />
      <span className="theme-pane-line" />
    </div>
  );
}

export function SettingsScreen({ settings, onUpdate, onBack, onAbout }: Props) {
  const [boardsDir, setBoardsDir] = useState<string | null>(null);
  const [active, setActive] = useState<SectionId>("appearance");
  const [backupError, setBackupError] = useState<string | null>(null);

  useEffect(() => {
    void getBoardsDir().then(setBoardsDir);
  }, []);

  // "Back up now" — mirrors every board to the chosen folder right away
  // (the same command the debounced auto-backup uses), then records the
  // timestamp so the row can show "last backup".
  const handleBackupNow = async () => {
    if (!settings.backupDir) return;
    setBackupError(null);
    try {
      const result = await runBackup(settings.backupDir);
      if (result) onUpdate({ lastBackupAt: result.backedUpAtMs });
    } catch (err) {
      console.error("Could not back up boards", err);
      setBackupError("Couldn't back up — is the backup folder still available?");
    }
  };

  const sections = SECTIONS.filter((s) => !s.desktopOnly || isDesktop);

  return (
    <div className="home">
      <header className="home-topbar" data-tauri-drag-region>
        <button className="breadcrumb-link" onClick={onBack} title="Back">
          <ArrowLeft size={14} />
          Back
        </button>
        <span className="home-app-name" data-tauri-drag-region>Settings</span>
        <div className="spacer" data-tauri-drag-region />
      </header>

      <div className="settings-body">
        <nav className="settings-nav" aria-label="Settings sections">
          {sections.map((s) => (
            <button
              key={s.id}
              className={`settings-nav-item${s.id === active ? " on" : ""}`}
              aria-current={s.id === active}
              onClick={() => setActive(s.id)}
            >
              <s.icon size={16} aria-hidden="true" />
              {s.label}
            </button>
          ))}
        </nav>

        <div className="settings-content">
          <div className="settings-content-inner">
            {active === "appearance" && (
              <SettingsPage id="appearance">
                <SettingsRow title="Theme" description="Pick a fixed look, or follow the system." stacked>
                  <div className="theme-grid" role="group" aria-label="Theme">
                    {THEMES.map((t) => (
                      <button
                        key={t.id}
                        className={`theme-option${t.id === settings.theme ? " on" : ""}`}
                        aria-pressed={t.id === settings.theme}
                        onClick={() => onUpdate({ theme: t.id })}
                      >
                        <ThemePreview id={t.id} />
                        {t.id === settings.theme && <Check className="theme-check" size={12} aria-hidden="true" />}
                        <span className="theme-option-label">{t.label}</span>
                      </button>
                    ))}
                  </div>
                </SettingsRow>

                <SettingsRow title="Accent color" description='Used for selection, highlights and "on" controls.'>
                  <div className="row accent-row">
                    <ColorField value={settings.accent} aria-label="Custom accent color" onChange={(hex) => onUpdate({ accent: hex.toUpperCase() })} />
                    <div className="accent-presets">
                      {ACCENT_PRESETS.map((hex) => (
                        <button
                          key={hex}
                          className={`accent-swatch${hex === settings.accent ? " on" : ""}`}
                          style={{ background: hex }}
                          aria-label={`Use ${hex} as the accent color`}
                          aria-pressed={hex === settings.accent}
                          onClick={() => onUpdate({ accent: hex })}
                        >
                          {hex === settings.accent && <Check size={12} aria-hidden="true" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </SettingsRow>

                <SettingsRow
                  title="Tool rail & Inspector"
                  description={
                    settings.panelLayout === "docked"
                      ? "Docked: flush sidebars that claim real width, like Photoshop's docked panels."
                      : "Floating: rounded cards that overlay the canvas (the default)."
                  }
                >
                  <div className="segmented" role="group" aria-label="Panel layout">
                    {PANEL_LAYOUTS.map((p) => (
                      <button key={p.id} className={p.id === settings.panelLayout ? "on" : ""} onClick={() => onUpdate({ panelLayout: p.id })}>
                        {p.label}
                      </button>
                    ))}
                  </div>
                </SettingsRow>

                <SettingsRow
                  title="Reopening a board"
                  description={
                    settings.rememberLastMode
                      ? "On: a board reopens in whichever window mode you last switched it to."
                      : "Off: every board opens in Board mode, regardless of how you left it."
                  }
                >
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.rememberLastMode}
                      onChange={(e) => onUpdate({ rememberLastMode: e.target.checked })}
                    />
                    Remember its last window mode
                  </label>
                </SettingsRow>

                {isDesktop && (
                  <SettingsRow
                    title="When the app launches"
                    description={
                      settings.startupBehavior === "lastBoard"
                        ? "Opens straight into whichever board you most recently edited."
                        : "Always shows the Boards screen (the default)."
                    }
                  >
                    <div className="segmented" role="group" aria-label="Startup behavior">
                      <button className={settings.startupBehavior === "home" ? "on" : ""} onClick={() => onUpdate({ startupBehavior: "home" })}>
                        Boards screen
                      </button>
                      <button
                        className={settings.startupBehavior === "lastBoard" ? "on" : ""}
                        onClick={() => onUpdate({ startupBehavior: "lastBoard" })}
                      >
                        Last board
                      </button>
                    </div>
                  </SettingsRow>
                )}

                <SettingsRow title="Reduce motion" description="Turns off hover/transition animations throughout the app.">
                  <label className="check">
                    <input type="checkbox" checked={settings.reduceMotion} onChange={(e) => onUpdate({ reduceMotion: e.target.checked })} />
                    Reduce motion
                  </label>
                </SettingsRow>

                <SettingsRow
                  title="Your name"
                  description={`Recorded as the author on a board's own change-history log — groundwork for a future collaboration feature, not shown anywhere yet. Nothing is sent anywhere; blank just stays "You".`}
                >
                  <label className="field">
                    <span className="label">Display name</span>
                    <input placeholder="You" value={settings.displayName} onChange={(e) => onUpdate({ displayName: e.target.value })} />
                  </label>
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "canvas" && (
              <SettingsPage id="canvas">
                <SettingsRow title="Grid" description="Snap dragged or resized items to an even grid.">
                  <label className="check">
                    <input type="checkbox" checked={settings.gridEnabled} onChange={(e) => onUpdate({ gridEnabled: e.target.checked })} />
                    Snap to grid
                  </label>
                  <label className="field">
                    <span className="label">Grid size · {settings.gridSize}px</span>
                    <input
                      type="range"
                      min={8}
                      max={64}
                      step={4}
                      disabled={!settings.gridEnabled}
                      value={settings.gridSize}
                      onChange={(e) => onUpdate({ gridSize: Number(e.target.value) })}
                    />
                  </label>
                </SettingsRow>

                <SettingsRow title="Pen defaults" description="What a freshly opened board's Pen tool starts with — doesn't affect a board already open." stacked>
                  <div className="row">
                    <label className="field">
                      <span className="label">Color</span>
                      <ColorField value={settings.defaultPenColor} aria-label="Default pen color" onChange={(hex) => onUpdate({ defaultPenColor: hex })} />
                    </label>
                    <label className="field">
                      <span className="label">Width · {settings.defaultPenWidth.toFixed(1)}px</span>
                      <input
                        type="range"
                        min={1}
                        max={12}
                        step={0.5}
                        value={settings.defaultPenWidth}
                        onChange={(e) => onUpdate({ defaultPenWidth: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                </SettingsRow>

                <SettingsRow title="Deleting items" description={keys("⌘Z always undoes a delete — this is an extra check before it happens.")}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.confirmDeleteItems}
                      onChange={(e) => onUpdate({ confirmDeleteItems: e.target.checked })}
                    />
                    Ask before deleting items
                  </label>
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "newBoard" && (
              <SettingsPage id="newBoard">
                <SettingsRow title="Sample text" description="Shown on a freshly added font card, before you type your own.">
                  <label className="field">
                    <span className="label">Sample text for font cards</span>
                    <input value={settings.defaultSampleText} onChange={(e) => onUpdate({ defaultSampleText: e.target.value })} />
                  </label>
                </SettingsRow>

                <SettingsRow title="Font card defaults" description="What role and weight a new font card starts with." stacked>
                  <div className="row">
                    <label className="field">
                      <span className="label">Default font role</span>
                      <select value={settings.defaultFontRole} onChange={(e) => onUpdate({ defaultFontRole: e.target.value as FontRole })}>
                        <option value="heading">Heading</option>
                        <option value="body">Body</option>
                        <option value="accent">Accent</option>
                      </select>
                    </label>
                    <label className="field">
                      <span className="label">Default weight · {settings.defaultFontWeight}</span>
                      <input
                        type="range"
                        min={100}
                        max={900}
                        step={100}
                        value={settings.defaultFontWeight}
                        onChange={(e) => onUpdate({ defaultFontWeight: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                </SettingsRow>

                <SettingsRow title="Note color" description="The paper color a freshly added note starts with.">
                  <div className="row">
                    <ColorField
                      value={settings.defaultNoteColor ?? "#FFF8D6"}
                      aria-label="Default note color"
                      onChange={(hex) => onUpdate({ defaultNoteColor: hex })}
                    />
                    {settings.defaultNoteColor && (
                      <button className="btn" onClick={() => onUpdate({ defaultNoteColor: null })}>
                        Reset to default
                      </button>
                    )}
                  </div>
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "export" && (
              <SettingsPage id="export">
                <SettingsRow title="Default format" description="The Inspector's own PNG/PDF buttons are unaffected.">
                  <div className="segmented" role="group" aria-label="Default export format">
                    {(["png", "pdf"] as ExportFormat[]).map((f) => (
                      <button key={f} className={f === settings.defaultExportFormat ? "on" : ""} onClick={() => onUpdate({ defaultExportFormat: f })}>
                        {f.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </SettingsRow>

                <SettingsRow title="Output scale" description="Higher scales produce a larger, sharper exported image.">
                  <div className="segmented" role="group" aria-label="Export scale">
                    {[1, 2, 3].map((s) => (
                      <button key={s} className={s === settings.exportScale ? "on" : ""} onClick={() => onUpdate({ exportScale: s })}>
                        {s}x
                      </button>
                    ))}
                  </div>
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "shelf" && isDesktop && (
              <SettingsPage id="shelf">
                <SettingsRow
                  title="Background capture"
                  description={`Collects images you copy (e.g. right-click → Copy Image on Pinterest) or screenshot (${SCREENSHOT_HINT}) while this app is open, so you can pick which ones to drop onto a board later — see the Shelf button in the tool rail (C). Each item there can go onto the board you have open, or be sent straight to any other board from its own menu, without switching tabs first.`}
                  stacked
                >
                  <label className="check">
                    <input type="checkbox" checked={settings.shelfWatchEnabled} onChange={(e) => onUpdate({ shelfWatchEnabled: e.target.checked })} />
                    Watch for new images
                  </label>
                  <p className="muted">
                    Off by default: the app never reads your clipboard unless this is turned on. While on, it only looks for image content and
                    new screenshot files on the Desktop — never text, and never anything already there before you turned this on.
                  </p>
                </SettingsRow>

                <SettingsRow
                  title="Capture from the web"
                  description={`Drag this to your bookmarks bar. On any webpage, click it, then click an image to copy it — with "Watch for new images" on, it lands in the Shelf with the page it came from attached. Some sites block reading their images directly; when that happens, it copies the image's link instead, which you can still paste (${keys("⌘V")}) straight into a board.`}
                  stacked
                >
                  <div className="row">
                    <a className="btn bookmarklet" href={bookmarkletHref()} onClick={(e) => e.preventDefault()} draggable>
                      <GripVertical size={14} className="bookmarklet-grip" />
                      <Images size={14} />
                      Capture to Moodboard
                    </a>
                    <button className="btn" onClick={() => void navigator.clipboard.writeText(BOOKMARKLET_CODE)}>
                      <Copy size={14} />
                      Copy code instead
                    </button>
                  </div>
                  <p className="muted bookmarklet-hint">
                    That's a bookmark, not a button — drag it up into your bookmarks bar. Clicking it here won't do anything; if you don't see a
                    bookmarks bar, use "Copy code instead" and paste it into a new bookmark you create by hand.
                  </p>
                </SettingsRow>

                <SettingsRow title="Item cap" description="Oldest items are dropped once the Shelf holds this many.">
                  <label className="field">
                    <span className="label">Keep up to · {settings.shelfMaxItems}</span>
                    <input
                      type="range"
                      min={6}
                      max={60}
                      step={2}
                      value={settings.shelfMaxItems}
                      onChange={(e) => onUpdate({ shelfMaxItems: Number(e.target.value) })}
                    />
                  </label>
                </SettingsRow>

                <SettingsRow
                  title="Also watch a folder"
                  description={
                    settings.shelfWatchFolder
                      ? `Any new image file in "${settings.shelfWatchFolder}" is added to the Shelf too.`
                      : "Not watching a second folder — only the clipboard and Desktop screenshots."
                  }
                  stacked
                >
                  <div className="row">
                    <button
                      className="btn"
                      onClick={() =>
                        void chooseFolder("Choose a folder for Moodboard Companion to watch").then((folder) => {
                          if (folder) onUpdate({ shelfWatchFolder: folder });
                        })
                      }
                    >
                      <FolderOpen size={14} />
                      Choose folder…
                    </button>
                    {settings.shelfWatchFolder && (
                      <button className="btn" onClick={() => onUpdate({ shelfWatchFolder: null })}>
                        Stop watching it
                      </button>
                    )}
                  </div>
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "storage" && isDesktop && (
              <SettingsPage id="storage">
                <SettingsRow title="Boards folder" description="Every board lives here as its own folder, forever — nothing is ever sent anywhere else." stacked>
                  <p className="muted settings-path">{boardsDir ?? "Loading…"}</p>
                  <button className="btn" onClick={() => void revealBoardsDir()}>
                    <FolderOpen size={14} />
                    {REVEAL_LABEL}
                  </button>
                </SettingsRow>

                <SettingsRow
                  title="Back up boards"
                  description={
                    settings.backupDir
                      ? `Copies every board to "${settings.backupDir}" after each save — a safety copy, not a sync. Nothing is ever restored from it automatically.${
                          settings.lastBackupAt ? ` Last backup ${new Date(settings.lastBackupAt).toLocaleString()}.` : ""
                        }`
                      : `Optional: keep a second copy of every board in a folder you choose (e.g. inside iCloud or Dropbox), so losing ${THIS_COMPUTER} doesn't lose your boards.`
                  }
                  stacked
                >
                  {settings.backupDir ? (
                    <>
                      <p className="muted settings-path">{settings.backupDir}</p>
                      <div className="row">
                        <button className="btn" onClick={() => void handleBackupNow()}>
                          <Download size={14} />
                          Back up now
                        </button>
                        <button className="btn" onClick={() => void revealPath(settings.backupDir!)}>
                          <FolderOpen size={14} />
                          {REVEAL_LABEL}
                        </button>
                        <button
                          className="btn"
                          onClick={() => {
                            setBackupError(null);
                            onUpdate({ backupDir: null, lastBackupAt: null });
                          }}
                        >
                          Stop backing up
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      className="btn"
                      onClick={() =>
                        void chooseFolder("Choose a backup folder").then((folder) => {
                          if (folder) onUpdate({ backupDir: folder });
                        })
                      }
                    >
                      <FolderOpen size={14} />
                      Choose backup folder…
                    </button>
                  )}
                  {backupError && (
                    <p className="muted" role="alert" style={{ color: "#b3261e" }}>
                      {backupError}
                    </p>
                  )}
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "shortcuts" && (
              <SettingsPage id="shortcuts">
                <SettingsRow stacked>
                  <dl className="shortcuts">
                    <dt>V / H / D</dt><dd>Select tool / Pan tool / Pen tool</dd>
                    <dt>N / P / F / S</dt><dd>Add note, palette, font, section</dd>
                    <dt>R / T / /</dt><dd>Add rectangle, text label, line</dd>
                    <dt>M</dt><dd>Add comment</dd>
                    <dt>{keys("⌘V or drop")}</dt><dd>Add images</dd>
                    <dt>Space + drag</dt><dd>Pan (any tool)</dd>
                    <dt>{keys("⌘ + scroll")}</dt><dd>Zoom</dd>
                    <dt>{keys("⇧1 / ⇧2")}</dt><dd>Zoom to fit board / zoom to selection</dd>
                    <dt>G</dt><dd>Grayscale</dd>
                    <dt>C</dt><dd>Show/hide the Shelf</dd>
                    <dt>{keys("⌘1–4")}</dt><dd>Board, Split, Dock, Float</dd>
                    <dt>{keys("⌃⌥M")}</dt><dd>Show/hide the Float window, from any app</dd>
                    <dt>{keys("⌘0")}</dt><dd>All boards</dd>
                    <dt>{keys("⌘⇧] / ⌘⇧[")}</dt><dd>Next / previous open tab</dd>
                    <dt>{keys("⌘W")}</dt><dd>Close the current tab</dd>
                    <dt>{keys("⌘Z / ⌘⇧Z")}</dt><dd>Undo / redo</dd>
                    <dt>{keys("⌘E")}</dt><dd>Export board (format set above, under Export)</dd>
                    <dt>{keys("⌘⇧S")}</dt><dd>Save board as a new copy</dd>
                    <dt>{keys("⌘S")}</dt><dd>Save now (autosave already runs continuously; this just flushes it immediately)</dd>
                    <dt>{keys("⌘\\")}</dt><dd>Hide/show this panel</dd>
                    <dt>{keys("⌘K")}</dt><dd>Command palette</dd>
                    <dt>{keys("⌘⇧F")}</dt><dd>Find by tag</dd>
                    <dt>I</dt><dd>Eyedropper (with a palette selected)</dd>
                    <dt>A</dt><dd>Attach to item (with a note selected)</dd>
                    <dt>L</dt><dd>Lock/unlock selected</dd>
                    <dt>{keys("⌘G / ⌘⇧G")}</dt><dd>Group / ungroup selected</dd>
                    <dt>Drag empty canvas</dt><dd>Marquee-select</dd>
                    <dt>⌫</dt><dd>Delete selected</dd>
                  </dl>
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "about" && (
              <SettingsPage id="about">
                <SettingsRow stacked>
                  <button className="btn" onClick={onAbout}>
                    <Info size={14} />
                    About Moodboard Companion
                  </button>
                </SettingsRow>
              </SettingsPage>
            )}

            {active === "reset" && (
              <SettingsPage id="reset">
                <SettingsRow
                  description="Resets everything on this page — theme, accent color, panel layout, new-board defaults, grid, pen defaults, export settings, shelf watching, startup behavior, reduce motion, your display name, your backup folder, and the window-mode-memory and delete-confirmation toggles. Doesn't touch any board."
                  stacked
                >
                  <button className="btn danger" onClick={() => onUpdate(DEFAULT_SETTINGS)}>
                    <RotateCcw size={14} />
                    Reset settings to defaults
                  </button>
                </SettingsRow>
              </SettingsPage>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
