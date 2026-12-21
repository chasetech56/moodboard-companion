import { useEffect, useState } from "react";
import { FolderInput, Trash2, X } from "lucide-react";
import { loadShelfImage, type ShelfItem } from "../lib/shelf";
import { listBoardsFromDisk, type BoardSummary } from "../lib/storage";

type Props = {
  items: ShelfItem[];
  /** The board currently open — excluded from "Send to…"'s list, since a
   *  plain click on the thumbnail already adds there. */
  currentFolder: string;
  onAdd: (item: ShelfItem) => void;
  /** Milanote-style target-board picker (task 46): sends a capture straight
   *  into a board that isn't the one currently open, without switching tabs
   *  first — see `lib/storage.ts`'s `appendImageToBoard`. */
  onSendToBoard: (item: ShelfItem, folder: string, boardName: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
};

/** A short, readable label for a capture's source — just the hostname, not
 *  the full URL (which can be long and isn't useful at this tray's scale). */
function sourceHost(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Lazily loads one shelf item's image, same pattern as Home.tsx's own
 *  `BoardThumb` — cheap even with the shelf's 24-item cap, since it only
 *  ever reads the one file a given tile actually renders. */
function ShelfThumb({ filename }: { filename: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadShelfImage(filename).then((result) => {
      if (!cancelled) setSrc(result);
    });
    return () => {
      cancelled = true;
    };
  }, [filename]);

  return src ? <img src={src} alt="" draggable={false} /> : <div className="shelf-thumb-loading" />;
}

/**
 * The Shelf panel: a floating tray (same card look as the Inspector/Tool
 * Rail) of images grabbed outside the app — a clipboard copy, or a macOS
 * screenshot saved to the Desktop (see src-tauri/src/shelf.rs) — while
 * watching is turned on in Settings. Clicking a tile adds it to the board at
 * the view center and removes it from the shelf in one step; the small ×
 * dismisses one without adding it.
 */
export function Shelf({ items, currentFolder, onAdd, onSendToBoard, onRemove, onClearAll, onClose }: Props) {
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const menuForId = menu?.id ?? null;
  // Fetched lazily (on the first "Send to…" click), then reused — this tray
  // doesn't need a live-updating board list, just a reasonably fresh one.
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);

  // Positioned from the clicked button's own screen rect and rendered as a
  // `position: fixed` sibling of `.shelf-grid`, not a child of it — that
  // grid is `overflow-x: auto`, and CSS forces an axis left at its default
  // ("visible") to become "auto" too once the other axis isn't, so it was
  // silently clipping the menu's vertical overflow along with any real
  // horizontal scroll. Measuring and escaping to a fixed position sidesteps
  // that entirely, rather than fighting the grid's own needed scroll clip.
  const openMenu = (id: string, buttonRect: DOMRect) => {
    setMenu({ id, x: buttonRect.left, y: buttonRect.top });
    if (!boards) void listBoardsFromDisk().then(setBoards);
  };

  // Closes the open menu on an outside click or Escape — there's no backdrop
  // here (unlike the command palette/dialogs), so this tray has to watch for
  // "clicked elsewhere" itself.
  useEffect(() => {
    if (!menuForId) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest(".shelf-send-menu, .shelf-send")) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuForId]);

  const menuItem = menu ? items.find((i) => i.id === menu.id) : undefined;
  const otherBoards = (boards ?? []).filter((b) => b.folder !== currentFolder);

  return (
    <aside className="shelf" aria-label="Shelf">
      <div className="shelf-head">
        <span className="label">Shelf · {items.length}</span>
        <div className="shelf-head-actions">
          {items.length > 0 && (
            <button className="link" onClick={onClearAll}>
              <Trash2 size={12} />
              Clear all
            </button>
          )}
          <button className="shelf-close" aria-label="Close shelf" title="Close" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="muted shelf-empty">
          Nothing here yet. Copy an image, or take a screenshot, while this app is running — it'll show up here to drop onto the board.
        </p>
      ) : (
        <ul className="shelf-grid">
          {items.map((item) => {
            const host = item.sourceUrl ? sourceHost(item.sourceUrl) : null;
            return (
              <li key={item.id}>
                <button className="shelf-item" title="Add to board" onClick={() => onAdd(item)}>
                  <ShelfThumb filename={item.filename} />
                </button>
                {host && <span className="shelf-source">{host}</span>}
                <button
                  className="shelf-send"
                  aria-label="Send to another board"
                  title="Send to another board"
                  onClick={(e) => (menuForId === item.id ? setMenu(null) : openMenu(item.id, e.currentTarget.getBoundingClientRect()))}
                >
                  <FolderInput size={12} />
                </button>
                <button className="shelf-dismiss" aria-label="Remove from shelf" title="Remove from shelf" onClick={() => onRemove(item.id)}>
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {menu && menuItem && (
        <div className="shelf-send-menu" style={{ left: menu.x, bottom: window.innerHeight - menu.y + 6 }}>
          {boards === null ? (
            <p className="muted">Loading boards…</p>
          ) : otherBoards.length === 0 ? (
            <p className="muted">No other boards yet.</p>
          ) : (
            otherBoards.map((b) => (
              <button
                key={b.folder}
                onClick={() => {
                  onSendToBoard(menuItem, b.folder, b.name);
                  setMenu(null);
                }}
              >
                {b.name}
              </button>
            ))
          )}
        </div>
      )}
    </aside>
  );
}
