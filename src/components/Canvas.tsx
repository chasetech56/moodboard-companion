import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type Dispatch, type PointerEvent as ReactPointerEvent } from "react";
import { Group, Link, Lock, Pin } from "lucide-react";
import type { Action, State } from "../store";
import type { Item } from "../types";
import { ItemView } from "./ItemView";
import { samplePixelAt } from "../lib/eyedropper";
import { pointInRect, rectFullyInside, rectOf, rectsOverlap, type Rect } from "../lib/geometry";
import { strokeOutlinePath } from "../lib/drawing";

/** Every item sharing `item.groupId` — just `[item.id]` if it isn't grouped.
 *  Clicking, marquee-selecting or dragging one grouped item always acts on
 *  the whole group, so this is the one place that decides "which ids". */
function groupMembers(item: Item, items: Item[]): string[] {
  if (!item.groupId) return [item.id];
  return items.filter((it) => it.groupId === item.groupId).map((it) => it.id);
}

type Props = {
  state: State;
  dispatch: Dispatch<Action>;
  grayscale: boolean;
  onCopyColor: (hex: string) => void;
  onDropFiles: (files: File[], at: { x: number; y: number }) => void;
  /** Eyedropper mode: the next click anywhere samples a color instead of selecting/dragging. */
  picking?: boolean;
  onPick?: (hex: string | null) => void;
  /** Attach mode (a note's "Attach to item" armed): the next click on an item
   *  attaches the note to it instead of selecting/dragging; empty canvas cancels. */
  attachPicking?: boolean;
  onAttachPick?: (targetId: string | null) => void;
  /** Dragging a note's own attach handle straight onto a target item — a
   *  faster alternative to arm-then-click for the same `attachedTo` edit. */
  onAttachDrop?: (noteId: string, targetId: string) => void;
  /** The tool rail's active tool — "pan" behaves like holding Space
   *  permanently, until switched back; "pen" draws a freehand stroke on
   *  drag instead of selecting/dragging/panning. */
  tool?: "select" | "pan" | "pen";
  /** A freehand pen stroke was just finished — (x, y, w, h) is its bounding
   *  box, `points` are fractions (0..1) of that box. */
  onDraw?: (x: number, y: number, w: number, h: number, points: { x: number; y: number }[]) => void;
  /** The pen tool's current color/width (set in the Inspector while the pen
   *  tool is active) — the in-progress preview is drawn in this exact style,
   *  not a generic dashed guide line, so what you see while drawing already
   *  looks like the stroke you're about to get. */
  penStyle?: { stroke: string; strokeWidth: number };
  /** An image whose src is still its lazy on-disk path is about to render
   *  above the thumbnail threshold — resolve it to full resolution. */
  onNeedFullImage?: (id: string) => void;
  /** The Settings screen's grid toggle/spacing (Appearance → Canvas) — off
   *  disables both the dot background and grid-snap, leaving item-to-item
   *  snapping untouched either way. Defaults match the original hardcoded
   *  behavior for any caller that doesn't pass it (there's currently just
   *  the one, App.tsx, which always does). */
  grid?: { enabled: boolean; size: number };
  /** How much of the viewport's left/right edge is actually covered by
   *  floating chrome (the Tool rail, the Inspector) that Canvas's own
   *  container has no idea about — it measures its own full clientWidth
   *  regardless, since those panels are position:absolute overlays, not
   *  layout siblings, in "floating" panel layout (tasks 10/26). Without
   *  this, zoomToFit/zoomToSelection could center an item exactly behind
   *  the Inspector — technically "in view," but invisible. Zero in
   *  "docked" panel layout, where the panels are real flex siblings and
   *  already reduce Canvas's measured width. */
  insets?: { left: number; right: number };
};

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const SNAP_THRESHOLD_PX = 6;
/** Default grid spacing — matches the dot background's original spacing, now
 *  overridable via the `grid` prop (Settings → Canvas). */
const DEFAULT_GRID_SIZE = 24;
/** Item types whose box is a real, visible boundary rather than
 *  content-driven (auto) height — these get `item.h` applied as a CSS
 *  height; every other type sizes to its own content instead. */
const HEIGHTED_TYPES = new Set<Item["type"]>(["image", "section", "note", "shape", "line", "drawing", "comment"]);

function boundsOf(ids: string[], items: Item[]): Rect {
  const sel = items.filter((it) => ids.includes(it.id));
  return {
    x0: Math.min(...sel.map((it) => it.x)),
    y0: Math.min(...sel.map((it) => it.y)),
    x1: Math.max(...sel.map((it) => it.x + it.w)),
    y1: Math.max(...sel.map((it) => it.y + it.h)),
  };
}

/** Whether (x, y) in viewport coordinates lands on an actual rendered
 *  character rather than just empty padding/background of whatever element
 *  is under the cursor. Used so dragging across a note's own text starts a
 *  native text selection instead of moving the note — a note's static view
 *  has no separate "grab" chrome outside the text itself, so this is what
 *  lets both coexist: drag over a letter to select, drag over empty padding
 *  to move the note, same as before. */
function pointIsOverText(x: number, y: number): boolean {
  if (typeof document.caretRangeFromPoint !== "function") return false;
  const range = document.caretRangeFromPoint(x, y);
  if (!range || range.startContainer.nodeType !== Node.TEXT_NODE) return false;
  // caretRangeFromPoint finds the *nearest* text position even when the
  // point is below/beside the actual glyphs (e.g. empty padding under a
  // short note) — confirm the point is truly inside one of that text
  // node's own rendered line rects, not just "closest text found".
  const textRange = document.createRange();
  textRange.selectNodeContents(range.startContainer);
  return Array.from(textRange.getClientRects()).some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
}

/** Snaps a moving rect's edges/centers to other items' edges/centers, and (if
 *  `gridSize` is given) to the nearest grid line on each axis — whichever
 *  candidate is closest wins, so an item nearby still takes priority over the
 *  grid at the same distance. All within `threshold` board units. */
function findSnap(moving: Rect, others: Item[], threshold: number, gridSize?: number): { dx: number; dy: number; lineX: number | null; lineY: number | null } {
  const movingXs = [moving.x0, moving.x1, (moving.x0 + moving.x1) / 2];
  const movingYs = [moving.y0, moving.y1, (moving.y0 + moving.y1) / 2];
  let dx = 0, bestDx = Infinity, lineX: number | null = null;
  let dy = 0, bestDy = Infinity, lineY: number | null = null;
  const tryX = (x: number) => {
    for (const mx of movingXs) {
      const d = Math.abs(x - mx);
      if (d < threshold && d < bestDx) { bestDx = d; dx = x - mx; lineX = x; }
    }
  };
  const tryY = (y: number) => {
    for (const my of movingYs) {
      const d = Math.abs(y - my);
      if (d < threshold && d < bestDy) { bestDy = d; dy = y - my; lineY = y; }
    }
  };
  for (const it of others) {
    tryX(it.x); tryX(it.x + it.w); tryX(it.x + it.w / 2);
    tryY(it.y); tryY(it.y + it.h); tryY(it.y + it.h / 2);
  }
  if (gridSize) {
    for (const mx of movingXs) tryX(Math.round(mx / gridSize) * gridSize);
    for (const my of movingYs) tryY(Math.round(my / gridSize) * gridSize);
  }
  return { dx, dy, lineX, lineY };
}

/** Resize-specific snap: only the free corner (`anchorX/Y` stays put) moves,
 *  so unlike `findSnap` this can't shift the whole box — it snaps the new
 *  width/height so the resulting right/bottom edge lands on another item's
 *  edge/center or a grid line. */
function findResizeSnap(anchorX: number, anchorY: number, w: number, h: number, others: Item[], threshold: number, gridSize?: number): { w: number; h: number; lineX: number | null; lineY: number | null } {
  const x1 = anchorX + w, y1 = anchorY + h;
  let bestX = Infinity, snappedX1 = x1, lineX: number | null = null;
  let bestY = Infinity, snappedY1 = y1, lineY: number | null = null;
  const tryX = (x: number) => { const d = Math.abs(x - x1); if (d < threshold && d < bestX) { bestX = d; snappedX1 = x; lineX = x; } };
  const tryY = (y: number) => { const d = Math.abs(y - y1); if (d < threshold && d < bestY) { bestY = d; snappedY1 = y; lineY = y; } };
  for (const it of others) {
    tryX(it.x); tryX(it.x + it.w); tryX(it.x + it.w / 2);
    tryY(it.y); tryY(it.y + it.h); tryY(it.y + it.h / 2);
  }
  if (gridSize) {
    tryX(Math.round(x1 / gridSize) * gridSize);
    tryY(Math.round(y1 / gridSize) * gridSize);
  }
  return { w: snappedX1 - anchorX, h: snappedY1 - anchorY, lineX, lineY };
}

/** How small an item's box can get while resizing. A line's own bounding
 *  box is its diagonal, so a straight horizontal/vertical line needs one
 *  dimension to go nearly to zero — every other type keeps a comfortable
 *  minimum so it stays visible and easy to grab again. */
function minSizeFor(type: Item["type"]): number {
  if (type === "line") return 4;
  if (type === "shape" || type === "drawing") return 24;
  return 80;
}

/** Where a ray from a rect's center toward (px, py) exits the rect — i.e.
 *  the point on the rect's own border closest to that direction. Used to
 *  draw a connector line from edge to edge instead of center to center,
 *  which would visually run straight through both cards. */
function clipToRect(cx: number, cy: number, px: number, py: number, rect: Rect): [number, number] {
  const dx = px - cx, dy = py - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  const halfW = (rect.x1 - rect.x0) / 2, halfH = (rect.y1 - rect.y0) / 2;
  const scale = Math.min(halfW / Math.abs(dx || 1e-6), halfH / Math.abs(dy || 1e-6));
  return [cx + dx * scale, cy + dy * scale];
}

/** The edge-to-edge line between two items' boxes, pointing center to center. */
function connectorLine(a: Item, b: Item): { x1: number; y1: number; x2: number; y2: number } {
  const ra = rectOf(a), rb = rectOf(b);
  const ca = { x: (ra.x0 + ra.x1) / 2, y: (ra.y0 + ra.y1) / 2 };
  const cb = { x: (rb.x0 + rb.x1) / 2, y: (rb.y0 + rb.y1) / 2 };
  const [x1, y1] = clipToRect(ca.x, ca.y, cb.x, cb.y, ra);
  const [x2, y2] = clipToRect(cb.x, cb.y, ca.x, ca.y, rb);
  return { x1, y1, x2, y2 };
}

/**
 * The infinite canvas: pan (scroll, Space+drag, middle-drag, or the tool
 * rail's Pan tool — all three drive the same drag-to-pan path), zoom
 * (⌘/Ctrl+scroll or pinch), drag items (snapping to other items' edges and
 * centers), resize from the corner handle, marquee-select on empty canvas.
 */
/** Imperative escape hatch for "frame this rect" — zoom/pan is Canvas-local
 *  state (viewportSize, the pixel size `view` has to fit into), so this is
 *  simpler than threading a request/handled pair of props through for what
 *  App.tsx's keyboard shortcuts need to trigger directly. */
export type CanvasHandle = { zoomToFit: () => void; zoomToSelection: () => void; zoomToItems: (ids: string[]) => void };

export const Canvas = forwardRef<CanvasHandle, Props>(function Canvas({
  state, dispatch, grayscale, onCopyColor, onDropFiles, picking, onPick, attachPicking, onAttachPick, onAttachDrop, onDraw,
  tool = "select", onNeedFullImage, penStyle, grid = { enabled: true, size: DEFAULT_GRID_SIZE }, insets = { left: 0, right: 0 },
}: Props, handleRef) {
  const ref = useRef<HTMLDivElement>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const panActive = tool === "pan" || spaceDown;
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [snapGuide, setSnapGuide] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [attachDrag, setAttachDrag] = useState<{ noteId: string; x: number; y: number } | null>(null);
  const [drawPoints, setDrawPoints] = useState<{ x: number; y: number }[] | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const { view, items, sampleText } = state.board;
  // Render order is simply the board's own item order — last item in the
  // array paints frontmost, exactly matching the Layers panel's convention
  // (topmost row in the list = frontmost on canvas) so the panel's drag-to-
  // reorder directly controls what's on top here. Previously sections were
  // force-sorted to always paint behind everything else; now that the panel
  // gives real manual z-order control, that forcing would just fight it —
  // a freshly added section simply starts on top until reordered, same as a
  // new layer/group appearing on top in a real layers panel.
  const renderOrder = items;

  // Viewport virtualization: don't mount a DOM node at all for an item far
  // outside the currently visible area, same idea ItemView's thumbnail/
  // full-res LOD swap already applies to image *resolution*, just applied
  // to DOM *presence* instead. Confirmed via a real 300-image board that
  // zooming into a visible cluster was repainting every item on the board
  // each frame, not just the ones actually on screen — this is the fix for
  // that (see CLAUDE.md). CULL_MARGIN_PX keeps a buffer of off-screen items
  // mounted on each side so panning doesn't visibly pop items in right at
  // the viewport edge — converted to board units by dividing by zoom, but
  // capped at CULL_MARGIN_MAX_BOARD_UNITS: left uncapped, that conversion
  // blows up at low zoom (400 screen px at 10% zoom is 4000 board units —
  // nearly a whole extra screenful of buffer on each side), which would
  // mount items well outside the real viewport at exactly the zoomed-out,
  // many-items-visible scale where keeping the mounted count honest matters
  // most.
  const CULL_MARGIN_PX = 400;
  const CULL_MARGIN_MAX_BOARD_UNITS = 600;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setViewportSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Zoom-to-fit (Shift+1) / zoom-to-selection (Shift+2) — frames a board-
  // space rect by picking the largest zoom that still fits it in the
  // current viewport (capped so a single tiny item doesn't zoom in absurdly
  // far), then centers it.
  useImperativeHandle(
    handleRef,
    () => {
      const frameRect = (rect: Rect) => {
        if (!viewportSize.width || !viewportSize.height) return;
        const usableW = Math.max(viewportSize.width - insets.left - insets.right, 1);
        const w = Math.max(rect.x1 - rect.x0, 1);
        const h = Math.max(rect.y1 - rect.y0, 1);
        const zoom = Math.min(4, Math.max(0.02, Math.min(usableW / w, viewportSize.height / h) * 0.85));
        const cx = (rect.x0 + rect.x1) / 2;
        const cy = (rect.y0 + rect.y1) / 2;
        const screenCenterX = insets.left + usableW / 2;
        dispatch({ type: "setView", view: { x: screenCenterX - cx * zoom, y: viewportSize.height / 2 - cy * zoom, zoom } });
      };
      const boundsOf = (list: Item[]): Rect => {
        const rects = list.map(rectOf);
        return {
          x0: Math.min(...rects.map((r) => r.x0)),
          y0: Math.min(...rects.map((r) => r.y0)),
          x1: Math.max(...rects.map((r) => r.x1)),
          y1: Math.max(...rects.map((r) => r.y1)),
        };
      };
      return {
        zoomToFit: () => {
          if (items.length) frameRect(boundsOf(items));
        },
        zoomToSelection: () => {
          const sel = items.filter((it) => state.selectedIds.includes(it.id));
          if (sel.length) frameRect(boundsOf(sel));
        },
        // Frames a given set of item ids directly, rather than reading
        // `state.selectedIds` — for a caller (ActivityPanel's jump-to-item,
        // task 58) that dispatches a fresh "select" and wants to zoom to it
        // in the same gesture: `state.selectedIds` wouldn't have the new
        // selection yet (React hasn't re-rendered this closure), but `items`
        // itself is unaffected by a selection change, so this has no such
        // staleness problem.
        zoomToItems: (ids: string[]) => {
          const sel = items.filter((it) => ids.includes(it.id));
          if (sel.length) frameRect(boundsOf(sel));
        },
      };
    },
    [items, state.selectedIds, viewportSize, dispatch, insets.left, insets.right],
  );

  const visibleItems =
    viewportSize.width && viewportSize.height
      ? (() => {
          const margin = Math.min(CULL_MARGIN_PX / view.zoom, CULL_MARGIN_MAX_BOARD_UNITS);
          const visibleRect: Rect = {
            x0: -view.x / view.zoom - margin,
            y0: -view.y / view.zoom - margin,
            x1: (-view.x + viewportSize.width) / view.zoom + margin,
            y1: (-view.y + viewportSize.height) / view.zoom + margin,
          };
          return renderOrder.filter((item) => rectsOverlap(visibleRect, rectOf(item)));
        })()
      : renderOrder;

  // Keep the latest view in a ref so the wheel listener never goes stale.
  // While a coalesced flush (below) is pending, this ref holds a value
  // that's ahead of the last-rendered `view` prop — skip the normal sync in
  // that case, or an unrelated re-render landing mid-gesture (e.g. a
  // selection change) would stomp the pending value with the stale one and
  // visibly stutter/jump the pan or zoom.
  const viewRef = useRef(view);
  const viewFlushScheduled = useRef(false);
  if (!viewFlushScheduled.current) viewRef.current = view;

  // A trackpad/mouse can report pointermove/wheel events far more often
  // than the display actually repaints — dispatching "setView" on every
  // single one re-renders the whole board tree (Inspector, Layers panel,
  // etc.) at that same inflated rate, which is wasted work that piles up
  // specifically during a sustained pan/zoom gesture. Coalescing to one
  // dispatch per animation frame (the most any of it could actually be
  // seen) cuts that back to the display's own refresh rate instead.
  const scheduleViewFlush = () => {
    if (viewFlushScheduled.current) return;
    viewFlushScheduled.current = true;
    requestAnimationFrame(() => {
      viewFlushScheduled.current = false;
      dispatch({ type: "setView", view: viewRef.current });
    });
  };

  const toBoard = (clientX: number, clientY: number) => {
    const rect = ref.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom };
  };

  // Wheel must be a non-passive listener so we can stop the page from scrolling.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const px = e.clientX - rect.left, py = e.clientY - rect.top;
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * Math.exp(-e.deltaY * 0.01)));
        const k = zoom / v.zoom;
        viewRef.current = { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
      } else {
        viewRef.current = { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY };
      }
      scheduleViewFlush();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [dispatch]);

  useEffect(() => {
    const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA"].includes(t.tagName));
    const down = (e: KeyboardEvent) => { if (e.code === "Space" && !isTyping(e.target)) { e.preventDefault(); setSpaceDown(true); } };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") setSpaceDown(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, []);

  /** Follow the pointer until release, calling onMove with the delta in screen pixels, then onEnd once. */
  /** Returns a `cancel()` that removes the listeners without firing `onEnd` —
   *  every existing caller just ignores it, only the pen tool (below) uses it
   *  to support Escape-cancelling an in-progress stroke. */
  const track = (e: ReactPointerEvent, onMove: (dx: number, dy: number) => void, onEnd?: () => void) => {
    let lastX = e.clientX, lastY = e.clientY;
    const move = (ev: PointerEvent) => {
      onMove(ev.clientX - lastX, ev.clientY - lastY);
      lastX = ev.clientX; lastY = ev.clientY;
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      onEnd?.();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
  };

  /** How far (board units) the pointer has to move past the last *captured*
   *  point before another one is recorded. A raw pointermove stream samples
   *  far denser than a stroke actually needs — thinning it here keeps the
   *  stored point list (and the live preview's outline rebuild on every
   *  move) small without visibly coarsening the result, since
   *  `strokeOutlinePath` already interpolates between whatever points
   *  survive. */
  const MIN_POINT_DIST = 1.5;

  /** The pen tool: tracks a freehand stroke in board coordinates (for the
   *  live smoothed preview below) and, on release, normalizes it to a 0..1
   *  box-relative point list and hands it to `onDraw`. Mirrors
   *  `onAttachHandlePointerDown`'s raw-client-point accumulation, since
   *  `toBoard` needs an absolute point, not a screen delta. A plain click
   *  (no real movement) is dropped rather than creating a zero-length item.
   *  Escape cancels the stroke entirely (no item created) — the one caller
   *  that uses `track`'s returned `cancel()`, since no other drag in this
   *  file has a meaningful "undo this gesture before release" moment. */
  const onPenPointerDown = (e: ReactPointerEvent) => {
    e.stopPropagation();
    let clientX = e.clientX, clientY = e.clientY;
    const pts = [toBoard(clientX, clientY)];
    setDrawPoints([...pts]);

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      cancelTrack();
      window.removeEventListener("keydown", onKeyDown);
      setDrawPoints(null);
    };
    window.addEventListener("keydown", onKeyDown);

    const cancelTrack = track(
      e,
      (dx, dy) => {
        clientX += dx;
        clientY += dy;
        const p = toBoard(clientX, clientY);
        const last = pts[pts.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) < MIN_POINT_DIST) return;
        pts.push(p);
        setDrawPoints([...pts]);
      },
      () => {
        window.removeEventListener("keydown", onKeyDown);
        setDrawPoints(null);
        if (pts.length < 2) return;
        const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
        const x0 = Math.min(...xs), y0 = Math.min(...ys);
        const rawW = Math.max(...xs) - x0, rawH = Math.max(...ys) - y0;
        const min = minSizeFor("drawing");
        const points = pts.map((p) => ({ x: (p.x - x0) / Math.max(1, rawW), y: (p.y - y0) / Math.max(1, rawH) }));
        onDraw?.(x0, y0, Math.max(min, rawW), Math.max(min, rawH), points);
      },
    );
  };

  const onBackgroundPointerDown = (e: ReactPointerEvent) => {
    if (picking) {
      onPick?.(samplePixelAt(e.clientX, e.clientY));
      return;
    }
    if (attachPicking) {
      onAttachPick?.(null);
      return;
    }
    if (e.button === 1 || panActive) {
      track(e, (dx, dy) => {
        const v = viewRef.current;
        viewRef.current = { ...v, x: v.x + dx, y: v.y + dy };
        scheduleViewFlush();
      });
      return;
    }
    if (e.button !== 0) return;
    if (tool === "pen") return onPenPointerDown(e);

    // Marquee-select: drag a box over empty canvas to select everything it touches.
    const rect = ref.current!.getBoundingClientRect();
    const start = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    let cur = { ...start };
    let dragged = false;
    const additive = e.shiftKey;
    const originalIds = state.selectedIds;

    const updateSelection = () => {
      const v = viewRef.current;
      const board: Rect = {
        x0: (Math.min(start.x, cur.x) - v.x) / v.zoom,
        y0: (Math.min(start.y, cur.y) - v.y) / v.zoom,
        x1: (Math.max(start.x, cur.x) - v.x) / v.zoom,
        y1: (Math.max(start.y, cur.y) - v.y) / v.zoom,
      };
      const hits = items.filter((it) => rectsOverlap(board, { x0: it.x, y0: it.y, x1: it.x + it.w, y1: it.y + it.h }));
      // A marquee touching one member of a group pulls in the whole group —
      // otherwise dragging the result would split a group apart.
      const hitIds = Array.from(new Set(hits.flatMap((it) => groupMembers(it, items))));
      dispatch({ type: "select", ids: additive ? Array.from(new Set([...originalIds, ...hitIds])) : hitIds });
    };

    track(
      e,
      (dx, dy) => {
        cur = { x: cur.x + dx, y: cur.y + dy };
        if (!dragged && Math.hypot(cur.x - start.x, cur.y - start.y) > 4) dragged = true;
        if (dragged) {
          setMarquee({ x0: Math.min(start.x, cur.x), y0: Math.min(start.y, cur.y), x1: Math.max(start.x, cur.x), y1: Math.max(start.y, cur.y) });
          updateSelection();
        }
      },
      () => {
        setMarquee(null);
        if (!dragged && !additive) dispatch({ type: "select", ids: [] });
      },
    );
  };

  const onItemPointerDown = (e: ReactPointerEvent, item: Item) => {
    if (picking) {
      e.stopPropagation();
      onPick?.(samplePixelAt(e.clientX, e.clientY));
      return;
    }
    if (attachPicking) {
      e.stopPropagation();
      onAttachPick?.(item.id);
      return;
    }
    if (e.button !== 0 || panActive) return onBackgroundPointerDown(e);
    if (tool === "pen") return onPenPointerDown(e);

    // A section, or a shape with no fill, is a transparent "frame" — its
    // own box still fills the exact same hit-testing area as any other
    // item, border-to-border, even though you can see straight through its
    // interior to whatever's behind it. Z-order is just the board's array
    // order (Task 28), and a freshly added or reordered frame can easily
    // end up frontmost over items that are spatially inside/behind it — at
    // which point every click meant for one of those items would otherwise
    // be swallowed by the frame's own empty interior instead (confirmed for
    // both cases: a section drawn around existing images, Task 31, and an
    // unfilled wireframe rectangle drawn around other items the same way).
    // Resolve to whatever real item is actually at this point first — other
    // frames stacked on top of each other don't count as "real" either, so
    // a stack of them still resolves past all of them to whatever's really
    // there. A click on a genuinely empty part of a frame still falls
    // through to the frame itself, below.
    const isFrame = (it: Item) => it.type === "section" || (it.type === "shape" && !it.filled);
    if (isFrame(item)) {
      const pt = toBoard(e.clientX, e.clientY);
      const under = items.filter((it) => it.id !== item.id && !isFrame(it) && pointInRect(pt, rectOf(it)));
      const topmost = under[under.length - 1];
      if (topmost) return onItemPointerDown(e, topmost);
    }

    e.stopPropagation();
    const members = groupMembers(item, items);
    const groupSelected = members.every((id) => state.selectedIds.includes(id));
    const ids = e.shiftKey
      ? groupSelected
        ? state.selectedIds.filter((id) => !members.includes(id))
        : [...state.selectedIds, ...members.filter((id) => !state.selectedIds.includes(id))]
      : groupSelected ? state.selectedIds : members;
    dispatch({ type: "select", ids });

    // Locked: selectable (so Inspector can unlock it) but not draggable.
    if (ids.some((id) => items.find((it) => it.id === id)?.locked)) return;

    // A note's (and a comment's, same reasoning) static (non-editing) display
    // is plain text with no separate "grab" area — so a pointerdown that
    // actually lands on a character starts a text selection instead of a
    // drag; empty padding still drags the item, same as before. (Editing
    // mode's <textarea> already handles this itself, via its own
    // onPointerDown stopPropagation — this check only matters for the
    // un-focused display.)
    if ((item.type === "note" || item.type === "comment") && pointIsOverText(e.clientX, e.clientY)) return;

    // Dragging a lone selected section also drags whatever's currently
    // inside its bounds — a frame-like effect, computed fresh here rather
    // than a persisted group, since a section isn't a real container (items
    // aren't reparented into it). Only when the section itself is the whole
    // selection: a section that's part of a bigger selection/group just
    // moves like any other member, no extra pull-in on top of that.
    const dragIds =
      ids.length === 1 && item.type === "section"
        ? [item.id, ...items.filter((it) => it.type !== "section" && rectFullyInside(rectOf(it), rectOf(item))).map((it) => it.id)]
        : ids;

    const startBounds = boundsOf(dragIds, items);
    const others = items.filter((it) => !dragIds.includes(it.id));
    let raw = { x: 0, y: 0 };
    let applied = { x: 0, y: 0 };

    track(
      e,
      (dx, dy) => {
        const z = viewRef.current.zoom;
        raw = { x: raw.x + dx / z, y: raw.y + dy / z };
        const moving: Rect = {
          x0: startBounds.x0 + raw.x,
          y0: startBounds.y0 + raw.y,
          x1: startBounds.x1 + raw.x,
          y1: startBounds.y1 + raw.y,
        };
        const snap = findSnap(moving, others, SNAP_THRESHOLD_PX / z, grid.enabled ? grid.size : undefined);
        const next = { x: raw.x + snap.dx, y: raw.y + snap.dy };
        setSnapGuide({ x: snap.lineX, y: snap.lineY });
        dispatch({ type: "move", ids: dragIds, dx: next.x - applied.x, dy: next.y - applied.y });
        applied = next;
      },
      () => setSnapGuide({ x: null, y: null }),
    );
  };

  const onResizePointerDown = (e: ReactPointerEvent, item: Item) => {
    e.stopPropagation();
    let { w, h } = item;
    const ratio = item.w / item.h;
    const others = items.filter((it) => it.id !== item.id);
    const min = minSizeFor(item.type);
    track(
      e,
      (dx, dy) => {
        const z = viewRef.current.zoom;
        w = Math.max(min, w + dx / z);
        // Sections, notes, shapes, lines and drawings all have an
        // independently-draggable bottom edge (a real, visible boundary,
        // not content-driven); an image derives h from w instead, keeping
        // its aspect ratio; every other card type doesn't apply h as a CSS
        // height at all (auto, content-driven), so dy is only meaningful
        // for the first group.
        const freeHeight =
          item.type === "section" || item.type === "note" || item.type === "shape" || item.type === "line" || item.type === "drawing" || item.type === "comment";
        if (freeHeight) h = Math.max(min, h + dy / z);
        const snap = findResizeSnap(item.x, item.y, w, h, others, SNAP_THRESHOLD_PX / z, grid.enabled ? grid.size : undefined);
        const snappedW = Math.max(min, snap.w);
        const snappedH = freeHeight ? Math.max(min, snap.h) : item.type === "image" ? snappedW / ratio : h;
        setSnapGuide({ x: snap.lineX, y: freeHeight ? snap.lineY : null });
        dispatch({ type: "update", id: item.id, patch: { w: Math.round(snappedW), h: Math.round(snappedH) } });
      },
      () => setSnapGuide({ x: null, y: null }),
    );
  };

  /** Dragging a note's own attach handle onto another item sets `attachedTo`
   *  directly on release — no arm-then-click needed, though that still works
   *  too. Tracks the raw client point (not just screen deltas) throughout,
   *  since the drop target is resolved with `elementFromPoint` at release. */
  const onAttachHandlePointerDown = (e: ReactPointerEvent, note: Item) => {
    e.stopPropagation();
    let clientX = e.clientX, clientY = e.clientY;
    const update = () => {
      const b = toBoard(clientX, clientY);
      setAttachDrag({ noteId: note.id, x: b.x, y: b.y });
    };
    update();
    track(
      e,
      (dx, dy) => {
        clientX += dx;
        clientY += dy;
        update();
      },
      () => {
        setAttachDrag(null);
        const targetEl = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-item-id]");
        const targetId = targetEl?.dataset.itemId;
        if (targetId && targetId !== note.id) onAttachDrop?.(note.id, targetId);
      },
    );
  };

  return (
    <div
      ref={ref}
      className={`canvas${panActive ? " panning" : ""}${grayscale ? " grayscale" : ""}${picking ? " picking" : ""}${attachPicking ? " attach-picking" : ""}${tool === "pen" && !panActive ? " pen" : ""}${grid.enabled ? "" : " no-grid"}`}
      onPointerDown={onBackgroundPointerDown}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
        if (files.length) onDropFiles(files, toBoard(e.clientX, e.clientY));
      }}
      style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${grid.size * view.zoom}px ${grid.size * view.zoom}px` }}
    >
      <div className="world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        <svg className="connections" aria-hidden="true">
          <defs>
            <marker id="connector-arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 Z" fill="var(--muted)" />
            </marker>
          </defs>
          {items.map((note) => {
            if (note.type !== "note" || !note.attachedTo) return null;
            const target = items.find((it) => it.id === note.attachedTo);
            if (!target) return null;
            const { x1, y1, x2, y2 } = connectorLine(note, target);
            return <line key={note.id} x1={x1} y1={y1} x2={x2} y2={y2} markerEnd="url(#connector-arrowhead)" />;
          })}
          {attachDrag && (() => {
            const note = items.find((it) => it.id === attachDrag.noteId);
            if (!note) return null;
            const r = rectOf(note);
            const [x1, y1] = clipToRect((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, attachDrag.x, attachDrag.y, r);
            return <line className="preview" x1={x1} y1={y1} x2={attachDrag.x} y2={attachDrag.y} markerEnd="url(#connector-arrowhead)" />;
          })()}
          {drawPoints && (
            <path
              stroke="none"
              d={strokeOutlinePath(drawPoints, penStyle?.strokeWidth ?? 2.5)}
              style={{ fill: penStyle?.stroke ?? "#6B6B6B" }}
            />
          )}
        </svg>
        {visibleItems.map((item) => {
          const selected = state.selectedIds.includes(item.id);
          return (
            <div
              key={item.id}
              data-item-id={item.id}
              className={`item item-${item.type}${selected ? " selected" : ""}${item.locked ? " locked" : ""}`}
              style={{ left: item.x, top: item.y, width: item.w, height: HEIGHTED_TYPES.has(item.type) ? item.h : undefined }}
              onPointerDown={(e) => onItemPointerDown(e, item)}
            >
              <ItemView
                item={item}
                sampleText={sampleText}
                onCopyColor={onCopyColor}
                onChangeNote={(text) => dispatch({ type: "update", id: item.id, patch: { text } })}
                onChangeSectionName={(name) => dispatch({ type: "update", id: item.id, patch: { name } })}
                onChangeText={(text) => dispatch({ type: "update", id: item.id, patch: { text } })}
                onChangeComment={(text) => dispatch({ type: "update", id: item.id, patch: { text } })}
                onToggleCommentResolved={(resolved) => dispatch({ type: "update", id: item.id, patch: { resolved } })}
                zoom={view.zoom}
                onNeedFullImage={onNeedFullImage}
              />
              {item.pinned && (
                <span className="pin-badge" title="Pinned to dock">
                  <Pin size={10} strokeWidth={2.5} />
                  Pinned
                </span>
              )}
              {item.locked && (
                <span className="lock-badge" title="Locked">
                  <Lock size={10} strokeWidth={2.5} />
                </span>
              )}
              {item.groupId && (
                <span className="group-badge" title="Part of a group">
                  <Group size={10} strokeWidth={2.5} />
                </span>
              )}
              {selected && !item.locked && <span className="resize-handle" onPointerDown={(e) => onResizePointerDown(e, item)} />}
              {item.type === "note" && selected && state.selectedIds.length === 1 && !item.locked && (
                <span
                  className="attach-handle"
                  title="Drag onto another item to attach this note to it"
                  onPointerDown={(e) => onAttachHandlePointerDown(e, item)}
                >
                  <Link size={10} strokeWidth={2.5} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {snapGuide.x !== null && <div className="snap-guide vertical" style={{ left: snapGuide.x * view.zoom + view.x }} />}
      {snapGuide.y !== null && <div className="snap-guide horizontal" style={{ top: snapGuide.y * view.zoom + view.y }} />}
      {marquee && (
        <div
          className="marquee"
          style={{ left: marquee.x0, top: marquee.y0, width: marquee.x1 - marquee.x0, height: marquee.y1 - marquee.y0 }}
        />
      )}
      {items.length === 0 && (
        <div className="empty-hint">
          Drop or paste images here. Press N for a note, P for a palette, F for a font.
        </div>
      )}
    </div>
  );
});
