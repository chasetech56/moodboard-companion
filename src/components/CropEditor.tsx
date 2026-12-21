import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from "react";
import { Crop as CropIcon } from "lucide-react";
import type { Crop } from "../lib/crop";
import { FULL_CROP } from "../lib/crop";

type Props = {
  src: string;
  initialCrop: Crop | undefined;
  onCommit: (crop: Crop, naturalW: number, naturalH: number) => void;
  onCancel: () => void;
};

// Fixed editor box the image is scaled to fit inside (contain), so the
// editor's own size never depends on the image's real resolution.
const BOX = 520;
const MIN_FRACTION = 0.05; // smallest allowed crop edge, as a fraction of the image

type Rect = { x: number; y: number; w: number; h: number };
type Handle = "nw" | "ne" | "sw" | "se" | "move" | null;

/**
 * A modal, non-destructive crop editor (PureRef-style crop, Milanote/Eagle-
 * style "edit in a focused overlay" presentation — same "backdrop + centered
 * card" shape as ConfirmDialog/CommandPalette/TemplatePicker, rather than an
 * in-canvas-transform-aware gizmo, which would need Canvas.tsx's own pan/zoom
 * math involved for comparatively little extra value here).
 */
export function CropEditor({ src, initialCrop, onCommit, onCancel }: Props) {
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [renderSize, setRenderSize] = useState<{ w: number; h: number } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const dragRef = useRef<{ handle: Handle; startRect: Rect; startX: number; startY: number } | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Same "focus something inside the overlay on mount" trick ConfirmDialog
  // uses — without it, Escape has nothing focused to bubble up from.
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  const onImgLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const scale = Math.min(BOX / nw, BOX / nh, 1);
    const rw = nw * scale;
    const rh = nh * scale;
    setNatural({ w: nw, h: nh });
    setRenderSize({ w: rw, h: rh });
    const c = initialCrop ?? FULL_CROP;
    setRect({ x: c.x * rw, y: c.y * rh, w: c.w * rw, h: c.h * rh });
  };

  const onPointerDown = (handle: Handle) => (e: ReactPointerEvent) => {
    if (!rect) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = { handle, startRect: rect, startX: e.clientX, startY: e.clientY };
    const move = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || !renderSize) return;
      const dx = ev.clientX - drag.startX;
      const dy = ev.clientY - drag.startY;
      setRect(applyDrag(drag.handle, drag.startRect, dx, dy, renderSize));
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const applyDrag = (handle: Handle, start: Rect, dx: number, dy: number, size: { w: number; h: number }): Rect => {
    const minW = size.w * MIN_FRACTION;
    const minH = size.h * MIN_FRACTION;
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    if (handle === "move") {
      const x = clamp(start.x + dx, 0, size.w - start.w);
      const y = clamp(start.y + dy, 0, size.h - start.h);
      return { ...start, x, y };
    }
    let { x, y, w, h } = start;
    const right = start.x + start.w;
    const bottom = start.y + start.h;
    if (handle === "nw" || handle === "sw") {
      x = clamp(start.x + dx, 0, right - minW);
      w = right - x;
    }
    if (handle === "ne" || handle === "se") {
      w = clamp(start.w + dx, minW, size.w - start.x);
    }
    if (handle === "nw" || handle === "ne") {
      y = clamp(start.y + dy, 0, bottom - minH);
      h = bottom - y;
    }
    if (handle === "sw" || handle === "se") {
      h = clamp(start.h + dy, minH, size.h - start.y);
    }
    return { x, y, w, h };
  };

  const commit = () => {
    if (!rect || !renderSize || !natural) return;
    const crop: Crop = { x: rect.x / renderSize.w, y: rect.y / renderSize.h, w: rect.w / renderSize.w, h: rect.h / renderSize.h };
    onCommit(crop, natural.w, natural.h);
  };

  const reset = () => {
    if (!renderSize) return;
    setRect({ x: 0, y: 0, w: renderSize.w, h: renderSize.h });
  };

  return (
    <div
      className="confirm-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          // See ConfirmDialog's own note: stopPropagation keeps this same
          // Escape from also bubbling to BoardScreen's window-level handler
          // and clearing the canvas selection underneath.
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="confirm-dialog crop-editor" role="dialog" aria-modal="true" aria-label="Crop image">
        <h2 className="confirm-title crop-editor-title">
          <CropIcon size={16} />
          Crop image
        </h2>
        <div className="crop-stage" style={{ width: renderSize?.w ?? BOX, height: renderSize?.h ?? BOX }}>
          <img src={src} alt="" onLoad={onImgLoad} draggable={false} className="crop-stage-img" />
          {rect && renderSize && (
            <>
              {/* Four dimming strips around the crop rect, rather than a
                  clip-path polygon — simpler and doesn't depend on the
                  evenodd fill-rule argument's inconsistent browser support. */}
              <div className="crop-mask" style={{ left: 0, top: 0, width: renderSize.w, height: rect.y }} />
              <div className="crop-mask" style={{ left: 0, top: rect.y + rect.h, width: renderSize.w, height: renderSize.h - rect.y - rect.h }} />
              <div className="crop-mask" style={{ left: 0, top: rect.y, width: rect.x, height: rect.h }} />
              <div className="crop-mask" style={{ left: rect.x + rect.w, top: rect.y, width: renderSize.w - rect.x - rect.w, height: rect.h }} />
              <div
                className="crop-rect"
                style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
                onPointerDown={onPointerDown("move")}
              >
                {(["nw", "ne", "sw", "se"] as const).map((h) => (
                  <span key={h} className={`crop-handle crop-handle-${h}`} onPointerDown={onPointerDown(h)} />
                ))}
              </div>
            </>
          )}
        </div>
        <div className="confirm-actions">
          <button className="btn" onClick={reset}>
            Reset
          </button>
          <div style={{ flex: 1 }} />
          <button ref={cancelRef} className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" onClick={commit}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
