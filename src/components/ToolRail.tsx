// Icons: lucide-react (ISC license) — swapped in for the hand-drawn SVGs
// this rail shipped with first. Those were readable once fixed up, but kept
// needing another fix-up (a broken palette path, an illegible pan icon);
// a maintained open-source set is just a better fit than this project
// hand-tracing bezier curves for every future tool icon.
import { ArrowUpRight, CaseSensitive, Contrast, Hand, Image as ImageIcon, Images, MessageSquare, MousePointer2, Palette, Pencil, Pipette, Square, SquareDashed, StickyNote, Type } from "lucide-react";

type Tool = "select" | "pan" | "pen";

type Props = {
  tool: Tool;
  setTool: (t: Tool) => void;
  onAdd: (type: "note" | "palette" | "font" | "section" | "shape" | "line" | "text" | "comment") => void;
  onImport: (files: File[]) => void;
  grayscale: boolean;
  setGrayscale: (v: boolean) => void;
  canEyedrop: boolean;
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  /** Shelf (src/components/Shelf.tsx) — images grabbed outside the app while
   *  Settings' watcher is on. Undefined when the Shelf is unavailable
   *  entirely (the browser preview has no Tauri backend to watch anything
   *  with), which hides the button rather than showing a dead one. */
  shelf?: { open: boolean; count: number; onToggle: () => void };
};

const ICON_SIZE = 18;
const ICON_STROKE = 1.6;

/**
 * The left-side tool rail (Photoshop-style icon strip): a persistent "which
 * tool is active" trio (Select/Pan/Pen) up top, then one-shot add actions,
 * then the eyedropper and grayscale toggles — every action here already has
 * a keyboard shortcut (V/H/D/N/P/F/S/R/T//M, I/G); the rail is a visible,
 * clickable alternative to memorizing them, not a replacement.
 */
export function ToolRail({ tool, setTool, onAdd, onImport, grayscale, setGrayscale, canEyedrop, eyedropperActive, onToggleEyedropper, shelf }: Props) {
  return (
    <nav className="tool-rail" role="toolbar" aria-label="Tools" aria-orientation="vertical">
      <button
        className={tool === "select" ? "on" : ""}
        aria-pressed={tool === "select"}
        title="Select (V)"
        aria-label="Select (V)"
        onClick={() => setTool("select")}
      >
        <MousePointer2 size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button
        className={tool === "pan" ? "on" : ""}
        aria-pressed={tool === "pan"}
        title="Pan (H, or hold Space)"
        aria-label="Pan (H, or hold Space)"
        onClick={() => setTool("pan")}
      >
        <Hand size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button
        className={tool === "pen" ? "on" : ""}
        aria-pressed={tool === "pen"}
        title="Pen — freehand draw (D)"
        aria-label="Pen — freehand draw (D)"
        onClick={() => setTool("pen")}
      >
        <Pencil size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>

      <div className="tool-rail-sep" role="separator" />

      <button title="Add section (S)" aria-label="Add section (S)" onClick={() => onAdd("section")}>
        <SquareDashed size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button title="Add note (N)" aria-label="Add note (N)" onClick={() => onAdd("note")}>
        <StickyNote size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button title="Add palette (P)" aria-label="Add palette (P)" onClick={() => onAdd("palette")}>
        <Palette size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button title="Add font (F)" aria-label="Add font (F)" onClick={() => onAdd("font")}>
        <CaseSensitive size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button title="Add rectangle (R)" aria-label="Add rectangle (R)" onClick={() => onAdd("shape")}>
        <Square size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button title="Add line (/)" aria-label="Add line (/)" onClick={() => onAdd("line")}>
        <ArrowUpRight size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button title="Add text label (T)" aria-label="Add text label (T)" onClick={() => onAdd("text")}>
        <Type size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button title="Add comment (M)" aria-label="Add comment (M)" onClick={() => onAdd("comment")}>
        <MessageSquare size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <label className="tool-rail-file" title="Add images…" aria-label="Add images…">
        <ImageIcon size={ICON_SIZE} strokeWidth={ICON_STROKE} />
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            onImport(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>

      <div className="tool-rail-sep" role="separator" />

      <button
        className={eyedropperActive ? "on" : ""}
        aria-pressed={eyedropperActive}
        disabled={!canEyedrop}
        title={canEyedrop ? "Eyedropper (I)" : "Eyedropper — select one palette first"}
        aria-label="Eyedropper (I)"
        onClick={onToggleEyedropper}
      >
        <Pipette size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>
      <button
        className={grayscale ? "on" : ""}
        aria-pressed={grayscale}
        title="Grayscale (G)"
        aria-label="Grayscale (G)"
        onClick={() => setGrayscale(!grayscale)}
      >
        <Contrast size={ICON_SIZE} strokeWidth={ICON_STROKE} />
      </button>

      {shelf && (
        <>
          <div className="tool-rail-sep" role="separator" />
          <button
            className={shelf.open ? "on" : ""}
            aria-pressed={shelf.open}
            title="Shelf — images grabbed outside the app (C)"
            aria-label="Shelf (C)"
            onClick={shelf.onToggle}
          >
            <Images size={ICON_SIZE} strokeWidth={ICON_STROKE} />
            {shelf.count > 0 && <span className="tool-rail-badge">{shelf.count > 9 ? "9+" : shelf.count}</span>}
          </button>
        </>
      )}
    </nav>
  );
}
