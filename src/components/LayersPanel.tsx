import { useEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent as ReactPointerEvent } from "react";
import {
  CaseSensitive,
  Check,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Palette as PaletteIcon,
  Pencil,
  PenLine,
  Square,
  SquareDashed,
  Trash2,
  Type,
  ArrowUpRight,
  StickyNote,
  MessageSquare,
} from "lucide-react";
import type { Action } from "../store";
import type { Board, Item } from "../types";
import { layerLabel, visualOrder } from "../lib/layers";

const ICONS: Record<Item["type"], typeof ImageIcon> = {
  image: ImageIcon,
  note: StickyNote,
  palette: PaletteIcon,
  font: CaseSensitive,
  section: SquareDashed,
  shape: Square,
  line: ArrowUpRight,
  text: Type,
  drawing: Pencil,
  comment: MessageSquare,
};

type Props = {
  board: Board;
  selected: Item[];
  dispatch: Dispatch<Action>;
  onRequestDelete: (ids: string[]) => void;
};

/** Fallback row height (px) used before the first real row has been measured
 *  — matches the CSS's own row padding/content size closely enough that
 *  there's no visible jump once the real measurement replaces it. */
const ROW_HEIGHT_FALLBACK = 28;
/** `.layers-list`'s own flex `gap` (styles.css) — folded into the measured
 *  row height so the spacer rows account for it too. */
const ROW_GAP = 2;
/** Extra rows kept mounted beyond the visible window on each side, so a
 *  small scroll or a drag-to-reorder gesture near the edge doesn't
 *  immediately run into an unmounted row. */
const OVERSCAN = 8;

/**
 * A Photoshop-style layers list: every item on the board, topmost (= frontmost
 * on canvas) first, with each section shown as a folder header followed by
 * its spatially-contained members indented underneath — the exact same
 * "what's inside this section" check Canvas.tsx already uses to drag a
 * section's contents along with it (not a real parent/child data relation,
 * just recomputed display grouping). Supports select, rename (an independent
 * `label` override — never the item's own content), lock and delete, plus
 * drag-to-reorder which rewrites the board's own item order (the sole
 * z-order authority — see Canvas.tsx's `renderOrder`).
 *
 * Reordering is plain pointer-event tracking (pointerdown/pointermove/
 * pointerup), not native HTML5 drag-and-drop — a first version used
 * `draggable`/`onDragStart`/`onDrop`, but a real trackpad/mouse drag
 * frequently never triggered it at all (confirmed: a simulated mouse drag
 * left the board's item order completely unchanged). Every other drag in
 * this app (item drag, resize, marquee, the pen tool) already uses plain
 * pointer events instead of native DnD, for the same reliability reason —
 * this just brings the layers list in line with that.
 */
export function LayersPanel({ board, selected, dispatch, onRequestDelete }: Props) {
  // `board` is a fresh object on every "setView" dispatch (one per pointer-
  // move while panning/zooming — see store.ts), even though `items` itself
  // hasn't changed. Without this, visualOrder's full array rebuild (plus its
  // section-membership scan) reran on every single frame of a pan/zoom
  // gesture for no reason — real, measured wasted work piling up exactly
  // during sustained panning, not a one-off cost.
  const { order, membership } = useMemo(() => visualOrder(board.items), [board.items]);
  const selectedIds = new Set(selected.map((i) => i.id));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; after: boolean } | null>(null);

  // Row-windowed rendering: with hundreds of items this list would mount
  // hundreds of <li> rows just to sit inside one 260px scrollable box —
  // only the rows actually in (or just past) view are rendered, the same
  // "don't mount what's offscreen" idea as Canvas.tsx's own viewport
  // culling, applied to a plain scrolling list instead of a panned/zoomed
  // canvas. Top/bottom spacer rows keep the scrollbar's size and position
  // correct without a measure-every-row virtualization library for a list
  // this simple — real row height is measured off the first rendered row
  // once mounted rather than trusted to a hardcoded guess.
  const listRef = useRef<HTMLUListElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT_FALLBACK);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const update = () => setViewportHeight(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLLIElement>(".layer-row");
    if (row) setRowHeight(row.getBoundingClientRect().height + ROW_GAP);
  }, [order.length]);

  const groupOf = (id: string) => membership.get(id) ?? null;

  const startDrag = (e: ReactPointerEvent, id: string) => {
    // Clicking the rename/lock/delete buttons (or an open rename input)
    // shouldn't also start a drag of the row underneath them.
    if ((e.target as HTMLElement).closest("button, input")) return;
    setDraggingId(id);
    let current: { id: string; after: boolean } | null = null;
    const move = (ev: PointerEvent) => {
      const row = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>(".layer-row");
      const targetId = row?.dataset.layerId;
      if (!row || !targetId || targetId === id || groupOf(id) !== groupOf(targetId)) {
        current = null;
        setDropTarget(null);
        return;
      }
      const rect = row.getBoundingClientRect();
      current = { id: targetId, after: ev.clientY > rect.top + rect.height / 2 };
      setDropTarget(current);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (current) {
        const ids = order.map((i) => i.id);
        ids.splice(ids.indexOf(id), 1);
        ids.splice(ids.indexOf(current.id) + (current.after ? 1 : 0), 0, id);
        dispatch({ type: "reorder", ids: [...ids].reverse() });
      }
      setDraggingId(null);
      setDropTarget(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  if (order.length === 0) {
    return <p className="muted">Nothing on the board yet.</p>;
  }

  const overscanPx = OVERSCAN * rowHeight;
  const startIndex = viewportHeight ? Math.max(0, Math.floor((scrollTop - overscanPx) / rowHeight)) : 0;
  const endIndex = viewportHeight ? Math.min(order.length, Math.ceil((scrollTop + viewportHeight + overscanPx) / rowHeight)) : order.length;
  const visibleOrder = order.slice(startIndex, endIndex);
  const topSpacer = startIndex * rowHeight;
  const bottomSpacer = (order.length - endIndex) * rowHeight;

  return (
    <ul className="layers-list" ref={listRef} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
      {topSpacer > 0 && <li aria-hidden="true" style={{ height: topSpacer, padding: 0, margin: 0, flex: "0 0 auto" }} />}
      {visibleOrder.map((item) => (
        <LayerRow
          key={item.id}
          item={item}
          indent={membership.has(item.id)}
          isSelected={selectedIds.has(item.id)}
          isDragging={draggingId === item.id}
          dropAt={dropTarget?.id === item.id ? (dropTarget.after ? "after" : "before") : null}
          dispatch={dispatch}
          onStartDrag={(e) => startDrag(e, item.id)}
          onRequestDelete={onRequestDelete}
        />
      ))}
      {bottomSpacer > 0 && <li aria-hidden="true" style={{ height: bottomSpacer, padding: 0, margin: 0, flex: "0 0 auto" }} />}
    </ul>
  );
}

function LayerRow({
  item, indent, isSelected, isDragging, dropAt, dispatch, onStartDrag, onRequestDelete,
}: {
  item: Item; indent: boolean; isSelected: boolean; isDragging: boolean; dropAt: "before" | "after" | null;
  dispatch: Dispatch<Action>; onStartDrag: (e: ReactPointerEvent) => void; onRequestDelete: (ids: string[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const Icon = ICONS[item.type];

  const commitRename = () => {
    const trimmed = draft.trim();
    dispatch({ type: "update", id: item.id, patch: { label: trimmed || undefined } });
    setEditing(false);
  };

  return (
    <li
      data-layer-id={item.id}
      className={`layer-row${indent ? " layer-row-indent" : ""}${isSelected ? " selected" : ""}${isDragging ? " dragging" : ""}${item.locked ? " locked" : ""}${dropAt ? ` drop-${dropAt}` : ""}`}
      onPointerDown={onStartDrag}
      onClick={() => !editing && dispatch({ type: "select", ids: [item.id] })}
    >
      <Icon size={14} strokeWidth={1.8} className="layer-icon" />
      {editing ? (
        <input
          autoFocus
          className="layer-name-input"
          value={draft}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitRename();
            if (e.key === "Escape") setEditing(false);
          }}
        />
      ) : (
        <span className="layer-name">{layerLabel(item)}</span>
      )}
      <button
        className="layer-rename"
        title={editing ? "Save name" : "Rename layer"}
        onClick={(e) => {
          e.stopPropagation();
          if (editing) {
            commitRename();
          } else {
            setDraft(layerLabel(item));
            setEditing(true);
          }
        }}
      >
        {editing ? <Check size={12} /> : <PenLine size={12} />}
      </button>
      <button
        className={`layer-lock${item.locked ? " on" : ""}`}
        title={item.locked ? "Unlock" : "Lock"}
        aria-pressed={!!item.locked}
        onClick={(e) => {
          e.stopPropagation();
          dispatch({ type: "update", id: item.id, patch: { locked: !item.locked } });
        }}
      >
        {item.locked ? <Lock size={12} /> : <LockOpen size={12} />}
      </button>
      <button
        className="layer-delete"
        title={item.locked ? "Unlock to delete" : "Delete"}
        disabled={item.locked}
        onClick={(e) => {
          e.stopPropagation();
          onRequestDelete([item.id]);
        }}
      >
        <Trash2 size={12} />
      </button>
    </li>
  );
}
