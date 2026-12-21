import { useEffect, useState } from "react";
import { CheckCircle2, Lock, MessageSquare } from "lucide-react";
import type { DrawingItem, ImageItem, Item, LineItem } from "../types";
import { readableOn } from "../lib/color";
import { loadGoogleFont } from "../lib/fonts";
import { THUMB_MAX_SIDE } from "../lib/thumbnail";
import { strokeOutlinePath } from "../lib/drawing";
import { cropImageStyle } from "../lib/crop";

type Props = {
  item: Item;
  sampleText: string;
  onCopyColor: (hex: string) => void;
  onChangeNote: (text: string) => void;
  onChangeSectionName: (name: string) => void;
  onChangeText: (text: string) => void;
  onChangeComment: (text: string) => void;
  onToggleCommentResolved: (resolved: boolean) => void;
  /** Current canvas zoom, used only to pick an image's resolution — see LOD_THRESHOLD_PX below. */
  zoom: number;
  /** An image whose src is still its lazy on-disk path needs resolving to full resolution. */
  onNeedFullImage?: (id: string) => void;
};

// Below this on-screen size (css px, either dimension), an image renders
// from its thumbnail instead of the full-resolution original. Thumbnails are
// generated at THUMB_MAX_SIDE — at or under that size a thumbnail is
// visually indistinguishable from the original, but skips decoding/painting
// a much larger original on every pan/zoom frame. A board with hundreds of
// full-res images, zoomed out or just with small items, is the case this
// exists for; a large image actually shown large still renders at full
// resolution, same as before this existed.
const LOD_THRESHOLD_PX = THUMB_MAX_SIDE;

/** A still-unresolved image's src is its on-disk path, not something an <img> can show. */
function isLazy(src: string): boolean {
  return src.startsWith("images/");
}

/**
 * An image on the canvas, picking a resolution and — if it's still lazy
 * (`loadBoardFromDisk` left `src` as the on-disk path, see `storage.ts`) and
 * about to be shown above the thumbnail's own resolution — asking for the
 * real thing. Split out from ItemView's switch (rather than an inline
 * useEffect in one of its cases) since a component's hooks can't live inside
 * a conditional branch of a bigger one.
 */
// Below this on-screen size, a 1-3px drop shadow is imperceptible anyway —
// dropping it there trades nothing visible for one less rasterized effect
// per image, specifically during a zoomed-out pan/zoom where hundreds of
// these can be on screen and recomposited every frame at once.
const SHADOW_MIN_PX = 32;

function ImageView({ item, zoom, onNeedFullImage }: { item: ImageItem; zoom: number; onNeedFullImage?: (id: string) => void }) {
  const onScreenSize = Math.max(item.w, item.h) * zoom;
  const lazy = isLazy(item.src);
  // A lazy src is never usable directly, regardless of on-screen size — stay
  // on the thumbnail (if there is one yet) until the real image arrives.
  const useThumb = item.thumbSrc != null && (lazy || onScreenSize <= LOD_THRESHOLD_PX);

  useEffect(() => {
    if (lazy && onScreenSize > LOD_THRESHOLD_PX) onNeedFullImage?.(item.id);
  }, [lazy, onScreenSize, item.id, onNeedFullImage]);

  // decoding="async" tells the engine to decode off the main thread instead
  // of blocking a paint on it — matters specifically here because viewport
  // culling (Canvas.tsx) means an image newly scrolled into view is a fresh
  // mount, not a cached repaint, so it has real decode work to do exactly
  // when panning/zooming is already busy.
  const img = (
    <img
      className="item-image-img"
      src={useThumb ? item.thumbSrc : item.src}
      alt={item.name}
      draggable={false}
      decoding="async"
      style={item.crop ? { position: "absolute", ...cropImageStyle(item.crop) } : undefined}
    />
  );

  // No crop: render exactly as before (a plain `<img class="item-image">`,
  // CSS `object-fit: cover`) — this wrapper is only needed once a crop
  // rectangle narrower than the full image is actually set.
  if (!item.crop) {
    return (
      <img
        className="item-image"
        src={useThumb ? item.thumbSrc : item.src}
        alt={item.name}
        draggable={false}
        decoding="async"
        style={{ opacity: item.opacity, ...(onScreenSize < SHADOW_MIN_PX ? { boxShadow: "none" } : undefined) }}
      />
    );
  }

  return (
    <div
      className="item-image item-image-cropped"
      style={{ opacity: item.opacity, ...(onScreenSize < SHADOW_MIN_PX ? { boxShadow: "none" } : undefined) }}
    >
      {img}
    </div>
  );
}

/** How one item looks on the canvas. Dragging and selection live in Canvas. */
export function ItemView({ item, sampleText, onCopyColor, onChangeNote, onChangeSectionName, onChangeText, onChangeComment, onToggleCommentResolved, zoom, onNeedFullImage }: Props) {
  switch (item.type) {
    case "image":
      return <ImageView item={item} zoom={zoom} onNeedFullImage={onNeedFullImage} />;

    case "note":
      return <Note text={item.text} onChange={onChangeNote} bg={item.bg} border={item.border} />;

    case "palette":
      return (
        <div className="card palette-card">
          <div className="card-head">
            <span>{item.name}</span>
            <span className="muted">{item.swatches.length} {item.swatches.length === 1 ? "color" : "colors"}</span>
          </div>
          <div className="swatch-row">
            {item.swatches.map((s, i) => (
              <button
                key={i}
                className="swatch"
                style={{ background: s.hex, color: readableOn(s.hex) }}
                title={`Copy ${s.hex}`}
                aria-label={`Copy ${s.hex}`}
                // Keep the click from starting a drag of the whole card.
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onCopyColor(s.hex)}
              >
                {s.locked && <Lock className="lock" size={10} strokeWidth={2.5} aria-label="Locked" />}
              </button>
            ))}
          </div>
          <div className="swatch-labels">
            {item.swatches.map((s, i) => (
              <span key={i}>{s.hex.replace("#", "")}</span>
            ))}
          </div>
        </div>
      );

    case "font":
      return (
        <FontCard
          family={item.family}
          role={item.role}
          weight={item.weight}
          italic={item.italic}
          letterSpacing={item.letterSpacing}
          lineHeight={item.lineHeight}
          sampleText={sampleText}
        />
      );

    case "section":
      return (
        <div className="section-box">
          <input
            className="section-label"
            value={item.name}
            aria-label="Section name"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onChangeSectionName(e.target.value)}
          />
        </div>
      );

    case "shape":
      return <div className="shape-box" style={{ background: item.filled ? item.fill : "transparent", borderColor: item.stroke }} />;

    case "line":
      return <LineView item={item} />;

    case "text":
      return <TextLabel text={item.text} fontSize={item.fontSize} onChange={onChangeText} />;

    case "drawing":
      return <DrawingView item={item} />;

    case "comment":
      return (
        <Comment
          text={item.text}
          resolved={item.resolved}
          onChange={onChangeComment}
          onToggleResolved={onToggleCommentResolved}
        />
      );
  }
}

function LineView({ item }: { item: LineItem }) {
  const markerId = `line-arrow-${item.id}`;
  return (
    <svg className="line-item" width="100%" height="100%">
      {item.arrow && (
        <defs>
          <marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 Z" fill={item.stroke} />
          </marker>
        </defs>
      )}
      <line x1={0} y1={0} x2={item.w} y2={item.h} stroke={item.stroke} strokeWidth={2.5} markerEnd={item.arrow ? `url(#${markerId})` : undefined} />
    </svg>
  );
}

// Points are stored as 0..1 fractions of the item's own box (see DrawingItem
// in types.ts) and multiplied back out by the item's *current* w/h on every
// render — so a resize stretches the stroke along with its box, the same as
// an image, with no separate "scale the points" step to keep in sync.
// Rendered as a filled, pressure-shaped outline (strokeOutlinePath, backed by
// perfect-freehand) rather than a fixed-width stroked line — the capture is a
// dense, slightly jittery pointer sample; the outline is what actually looks
// hand-drawn, tapering at the ends, rather than a uniform ribbon.
function DrawingView({ item }: { item: DrawingItem }) {
  const pts = item.points.map((p) => ({ x: p.x * item.w, y: p.y * item.h }));
  return (
    <svg className="drawing-item" width="100%" height="100%">
      <path d={strokeOutlinePath(pts, item.strokeWidth ?? 2.5)} fill={item.stroke} stroke="none" />
    </svg>
  );
}

function TextLabel({ text, fontSize, onChange }: { text: string; fontSize: number; onChange: (t: string) => void }) {
  const [editing, setEditing] = useState(text === "");
  if (editing) {
    return (
      <textarea
        className="text-label-input"
        autoFocus
        defaultValue={text}
        placeholder="Label…"
        style={{ fontSize }}
        onPointerDown={(e) => e.stopPropagation()}
        onBlur={(e) => {
          onChange(e.currentTarget.value);
          setEditing(false);
        }}
      />
    );
  }
  return (
    <div className="text-label" style={{ fontSize }} onDoubleClick={() => setEditing(true)} title="Double-click to edit">
      {text || <span className="muted">Double-click to edit</span>}
    </div>
  );
}

function Note({ text, onChange, bg, border }: { text: string; onChange: (t: string) => void; bg?: string; border?: string }) {
  const [editing, setEditing] = useState(text === "");
  // Absent bg/border (every note before this setting existed) means
  // --note-bg/--note-border decide, same themed yellow as always — this
  // style object is a no-op then, not an override.
  const style = bg || border ? { background: bg, borderColor: border } : undefined;
  if (editing) {
    return (
      <textarea
        className="note"
        style={style}
        autoFocus
        defaultValue={text}
        placeholder="Write a note…"
        onPointerDown={(e) => e.stopPropagation()}
        onBlur={(e) => {
          onChange(e.currentTarget.value);
          setEditing(false);
        }}
      />
    );
  }
  return (
    <div className="note" style={style} onDoubleClick={() => setEditing(true)} title="Double-click to edit">
      {text || <span className="muted">Empty note</span>}
    </div>
  );
}

// Async-collaboration feedback (see CommentItem in types.ts), not board
// content — visually distinct from Note's sticky-yellow look (its own
// --comment-bg/--comment-border, styles.css) and never drawn into a PNG/PDF
// export (boardRender.ts skips this type). "Resolved" dims it rather than
// hiding it — a resolved comment's own existence is still useful context,
// same reasoning the history log never deletes past entries.
function Comment({ text, resolved, onChange, onToggleResolved }: {
  text: string; resolved?: boolean; onChange: (t: string) => void; onToggleResolved: (r: boolean) => void;
}) {
  const [editing, setEditing] = useState(text === "");
  const head = (
    <div className="comment-head" onPointerDown={(e) => e.stopPropagation()}>
      <MessageSquare size={13} strokeWidth={2.5} />
      <label className="comment-resolve">
        <input type="checkbox" checked={!!resolved} onChange={(e) => onToggleResolved(e.target.checked)} />
        Resolved
      </label>
    </div>
  );
  if (editing) {
    return (
      <div className={`comment${resolved ? " resolved" : ""}`}>
        {head}
        <textarea
          className="comment-body"
          autoFocus
          defaultValue={text}
          placeholder="Leave feedback…"
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={(e) => {
            onChange(e.currentTarget.value);
            setEditing(false);
          }}
        />
      </div>
    );
  }
  return (
    <div className={`comment${resolved ? " resolved" : ""}`}>
      {head}
      <div className="comment-body" onDoubleClick={() => setEditing(true)} title="Double-click to edit">
        {resolved && <CheckCircle2 className="comment-resolved-icon" size={12} strokeWidth={2.5} />}
        {text || <span className="muted">Double-click to edit</span>}
      </div>
    </div>
  );
}

export function FontCard({ family, role, weight, italic, letterSpacing, lineHeight, sampleText, size = 28 }: {
  family: string; role: string; weight: number; italic?: boolean; letterSpacing?: number; lineHeight?: number;
  sampleText: string; size?: number;
}) {
  useEffect(() => loadGoogleFont(family, weight, italic), [family, weight, italic]);
  return (
    <div className="card font-card">
      <div className="card-head">
        <span>{family}</span>
        <span className="tag">{role}</span>
      </div>
      <div
        className="font-sample"
        style={{
          fontFamily: `"${family}", system-ui`,
          fontWeight: weight,
          fontStyle: italic ? "italic" : "normal",
          letterSpacing: letterSpacing ? `${letterSpacing}em` : undefined,
          lineHeight: lineHeight ?? undefined,
          fontSize: size,
        }}
      >
        {sampleText}
      </div>
    </div>
  );
}
