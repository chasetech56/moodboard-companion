import { useEffect, useRef, useState } from "react";
import { Copy, FolderInput, Plus, Search, Settings, Trash2, Upload } from "lucide-react";
import { useBoardList } from "../store";
import { loadThumbnail, type BoardSummary } from "../lib/storage";
import { BOARD_TEMPLATES } from "../lib/templates";
import { keys, THIS_COMPUTER } from "../lib/platform";
import { CommandPalette, type Command } from "./CommandPalette";
import { ConfirmDialog } from "./ConfirmDialog";
import { TemplatePicker } from "./TemplatePicker";

type Props = {
  onOpen: (folder: string, name: string) => void;
  onSettings: () => void;
  defaultSampleText: string;
  /** So a tab left open for a board that's just been deleted here doesn't
   *  point at a now-missing folder. */
  onBoardDeleted?: (folder: string) => void;
};
type Sort = "recent" | "name";

const MODE_LABEL: Record<string, string> = { board: "Board", split: "Split", dock: "Dock", float: "Float" };

// "12 minutes ago" — for the single Continue card.
function verboseTime(ms: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

// "12 min ago" / "Yesterday" / "Last week" — for the grid cards.
function compactTime(ms: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "Last week";
  return `${Math.round(days / 7)} weeks ago`;
}

/** Shortens a long note so it fits as a one-line search-match caption. */
function snippet(text: string, max = 60): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * Whether a board matches a search query, and — when the match isn't just
 * the board's own name — a short label saying where it was found, so a
 * board showing up in results never looks unexplained. Checked in this
 * order (name first, then each content category) and stops at the first
 * hit: a board can match on several, but only one reason is worth showing.
 */
function matchBoard(b: BoardSummary, query: string): { match: boolean; reason?: string } {
  const q = query.trim().toLowerCase();
  if (!q) return { match: true };
  if (b.name.toLowerCase().includes(q)) return { match: true };
  const note = b.notes.find((n) => n.toLowerCase().includes(q));
  if (note) return { match: true, reason: `Note: "${snippet(note)}"` };
  const color = b.colors.find((c) => c.toLowerCase().includes(q));
  if (color) return { match: true, reason: `Color ${color}` };
  const font = b.fonts.find((f) => f.toLowerCase().includes(q));
  if (font) return { match: true, reason: `Font: ${font}` };
  const image = b.images.find((f) => f.toLowerCase().includes(q));
  if (image) return { match: true, reason: `Image: ${image}` };
  const section = b.sections.find((s) => s.toLowerCase().includes(q));
  if (section) return { match: true, reason: `Section: ${section}` };
  const tag = b.tags.find((t) => t.toLowerCase().includes(q));
  if (tag) return { match: true, reason: `Tag: ${tag}` };
  const comment = b.comments.find((c) => c.toLowerCase().includes(q));
  if (comment) return { match: true, reason: `Comment: "${snippet(comment)}"` };
  const text = b.texts.find((t) => t.toLowerCase().includes(q));
  if (text) return { match: true, reason: `Text: "${snippet(text)}"` };
  return { match: false };
}

function continueMeta(b: BoardSummary): string {
  const counts = [
    b.imageCount && `${b.imageCount} image${b.imageCount === 1 ? "" : "s"}`,
    b.paletteCount && `${b.paletteCount} palette${b.paletteCount === 1 ? "" : "s"}`,
    b.fontCount && `${b.fontCount} font${b.fontCount === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return [`Edited ${verboseTime(b.modifiedMs)}`, ...counts].join(" · ");
}

/** A board card's thumbnail: the first image's preview, loaded lazily, or a plain placeholder box if there isn't one. */
function BoardThumb({ folder, filename, className }: { folder: string; filename: string | null; className: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    setSrc(null);
    if (!filename) return;
    let cancelled = false;
    void loadThumbnail(folder, filename).then((result) => {
      if (!cancelled) setSrc(result);
    });
    return () => {
      cancelled = true;
    };
  }, [folder, filename]);

  return src ? <img className={className} src={src} alt="" /> : <div className={className} />;
}

export function Home({ onOpen, onSettings, defaultSampleText, onBoardDeleted }: Props) {
  const { boards, loading, error, createBoard, duplicateBoard, deleteBoard, importBoard } = useBoardList();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [showPalette, setShowPalette] = useState(false);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCreate = async () => {
    const { folder, name } = await createBoard(undefined, defaultSampleText);
    onOpen(folder, name);
  };

  // "Blank board" (templateId null) is the same as handleCreate above; any
  // other id looks up its template and seeds the new board with its items.
  const handleCreateFromTemplate = async (templateId: string | null) => {
    setShowTemplatePicker(false);
    const template = templateId ? BOARD_TEMPLATES.find((t) => t.id === templateId) : undefined;
    const { folder, name } = await createBoard(undefined, defaultSampleText, template?.build());
    onOpen(folder, name);
  };

  const handleImport = async (files: File[]) => {
    if (!files.length) return;
    const { folder, name } = await createBoard(files, defaultSampleText);
    onOpen(folder, name);
  };

  // "Import board package…" (task 50) — unlike the create/import-images
  // handlers above, picking a bad file here is a real, expected failure
  // mode (any random .zip, not just this app's own exports), so this is
  // the one Home action worth a user-visible error message rather than
  // letting it propagate as a silent unhandled rejection.
  const handleImportPackage = async () => {
    setImportError(null);
    try {
      const result = await importBoard();
      if (result) onOpen(result.folder, result.name);
    } catch (err) {
      console.error("Could not import board package", err);
      setImportError(err instanceof Error ? err.message : "Couldn't import that file.");
    }
  };

  // Deleting a whole board folder is irreversible, so this needs a real
  // confirmation step — not `window.confirm()` (tried first; it isn't
  // reliably backed by a native dialog in Tauri's webview, so it resolved
  // with no visible prompt at all, which looked exactly like "the button
  // does nothing"), and not a bare two-click button either (tried next;
  // worked, but felt like an extra, easy-to-trigger-by-accident step rather
  // than an actual confirmation). `ConfirmDialog` is this app's first real
  // modal — a plain DOM overlay, so it isn't at the mercy of the webview's
  // native-dialog support at all.
  const [deleteTarget, setDeleteTarget] = useState<BoardSummary | null>(null);

  // ⌘N: start a new board; ⌘K: the command palette — same two shortcuts
  // BoardScreen offers once a board is open, so switching between Home and a
  // board doesn't mean relearning which shortcuts work where.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        void handleCreate();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Built fresh each render the palette is open for, same reasoning as
  // BoardScreen's own command list (App.tsx) — cheap, and avoids tracking a
  // dependency list for every piece of state a command depends on.
  const commands: Command[] = [
    { id: "new-board", label: "New board", hint: "⌘N", run: () => void handleCreate() },
    { id: "new-board-template", label: "New board from template…", run: () => setShowTemplatePicker(true) },
    { id: "import-images", label: "Import images…", run: () => fileInputRef.current?.click() },
    { id: "import-package", label: "Import board package…", run: () => void handleImportPackage() },
    { id: "settings", label: "Settings", run: onSettings },
    ...boards.map((b): Command => ({ id: `open-${b.folder}`, label: `Open "${b.name}"`, run: () => onOpen(b.folder, b.name) })),
  ];

  const searching = query.trim().length > 0;
  const matches = boards.map((b) => ({ board: b, ...matchBoard(b, query) })).filter((m) => m.match);
  const sorted = sort === "name" ? [...matches].sort((a, b) => a.board.name.localeCompare(b.board.name)) : matches;
  const continueBoard = !searching ? boards[0] : undefined;

  return (
    <div className="home">
      <header className="home-topbar" data-tauri-drag-region>
        <span className="home-app-name" data-tauri-drag-region>Moodboard Companion</span>
        <div className="spacer" data-tauri-drag-region />
        <label className="home-search">
          <Search size={14} aria-hidden="true" />
          <input
            aria-label="Search boards, notes, colors, fonts and images"
            placeholder="Search boards, notes, colors…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button className="home-icon-btn" aria-label="Settings" title="Settings" onClick={onSettings}>
          <Settings size={14} aria-hidden="true" />
        </button>
      </header>

      <div className="home-main">
        <div className="home-title-row">
          <div>
            <h1>Boards</h1>
            <p className="home-subtitle">Saved on {THIS_COMPUTER} in ~/Moodboards</p>
          </div>
          <div className="home-actions">
            <label className="btn file-btn">
              <Upload size={14} />
              Import images…
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  void handleImport(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
            </label>
            <button className="btn" onClick={() => void handleImportPackage()} title="Import a .zip board package exported from this app">
              <FolderInput size={14} />
              Import package…
            </button>
            <button className="btn primary" onClick={() => void handleCreate()} title={keys("New board (⌘N)")}>
              <Plus size={14} />
              New board&nbsp;&nbsp;{keys("⌘N")}
            </button>
          </div>
        </div>
        {importError && <p className="home-import-error">{importError}</p>}

        {loading ? (
          <p className="muted home-empty">Loading your boards…</p>
        ) : error ? (
          <p className="muted home-empty">{error}</p>
        ) : (
          <>
            {continueBoard && (
              <section aria-label="Continue">
                <h2 className="home-section-label">Continue where you left off</h2>
                <button className="continue-card" onClick={() => onOpen(continueBoard.folder, continueBoard.name)}>
                  <BoardThumb folder={continueBoard.folder} filename={continueBoard.thumbFile} className="continue-thumb" />
                  <div className="continue-info">
                    <div className="continue-name">{continueBoard.name}</div>
                    <div className="continue-meta">{continueMeta(continueBoard)}</div>
                    <div className="continue-meta">Last opened in {MODE_LABEL[continueBoard.lastMode] ?? "Board"} mode</div>
                  </div>
                </button>
              </section>
            )}

            <section aria-label="All boards">
              <div className="all-boards-head">
                <h2 className="home-section-label">All boards</h2>
                <div role="group" aria-label="Sort" className="segmented small">
                  <button className={sort === "recent" ? "on" : ""} onClick={() => setSort("recent")}>Recent</button>
                  <button className={sort === "name" ? "on" : ""} onClick={() => setSort("name")}>Name</button>
                </div>
              </div>
              {sorted.length === 0 ? (
                <p className="muted home-empty">
                  {searching ? `No boards match "${query}".` : 'No boards yet — click "New board" to start one.'}
                </p>
              ) : (
                <div className="home-grid" role="list">
                  {sorted.map(({ board: b, reason }) => (
                    <div key={b.folder} className="board-card" role="listitem">
                      <button className="board-card-open" onClick={() => onOpen(b.folder, b.name)}>
                        <BoardThumb folder={b.folder} filename={b.thumbFile} className="board-card-thumb" />
                        <span className="board-card-name">{b.name}</span>
                        <span className="muted board-card-meta">{reason ?? compactTime(b.modifiedMs)}</span>
                      </button>
                      <div className="board-card-actions">
                        <button
                          className="board-card-action"
                          title="Duplicate"
                          aria-label={`Duplicate "${b.name}"`}
                          onClick={() => void duplicateBoard(b.folder)}
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          className="board-card-action danger"
                          title="Delete"
                          aria-label={`Delete "${b.name}"`}
                          onClick={() => setDeleteTarget(b)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {!searching && (
                    <button className="new-board-tile" onClick={() => setShowTemplatePicker(true)}>
                      <Plus size={16} />
                      New board
                    </button>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
      {showPalette && <CommandPalette commands={commands} onClose={() => setShowPalette(false)} />}
      {showTemplatePicker && (
        <TemplatePicker onPick={(id) => void handleCreateFromTemplate(id)} onCancel={() => setShowTemplatePicker(false)} />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete board"
          message={`Delete "${deleteTarget.name}"? This can't be undone.`}
          confirmLabel="Delete"
          danger
          onConfirm={() => {
            void deleteBoard(deleteTarget.folder);
            onBoardDeleted?.(deleteTarget.folder);
            setDeleteTarget(null);
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
