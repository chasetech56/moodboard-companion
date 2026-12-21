// Renders a board to a PNG, for export. Draws each item type directly with
// the Canvas 2D API rather than rasterizing the live DOM — the DOM/CSS
// rasterization route (serialize to an SVG <foreignObject>, draw that to a
// canvas) loses the page's stylesheet entirely once it's a standalone data
// URL, so every class-based style would need re-inlining anyway. A purpose
// -built renderer is more work up front but has none of that fragility.
// Not a pixel-perfect replica of the live canvas (no pin badges, shadows,
// or exact font metrics) — a faithful, shareable picture of the board.

import type { Board, Item } from "../types";
import { loadGoogleFont } from "./fonts";
import { fillStrokeOutline } from "./drawing";
import { cropToSourceRect } from "./crop";

const PADDING = 48;
const DEFAULT_EXPORT_SCALE = 2; // retina-quality output, used unless the caller passes its own (Settings → Export)

// Exported so htmlExport.ts's read-only view can lay out the same bounding
// box/padding as the PNG/PDF export, instead of a second copy of this math.
export function boardBounds(items: Item[]) {
  if (items.length === 0) return { x0: 0, y0: 0, x1: 400, y1: 300 };
  return {
    x0: Math.min(...items.map((i) => i.x)),
    y0: Math.min(...items.map((i) => i.y)),
    x1: Math.max(...items.map((i) => i.x + i.w)),
    y1: Math.max(...items.map((i) => i.y + i.h)),
  };
}

function loadImageEl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#bdbdbd";
  ctx.stroke();
}

export type RenderedBoard = { dataUrl: string; width: number; height: number };

export async function renderBoardToPng(board: Board, scale: number = DEFAULT_EXPORT_SCALE): Promise<RenderedBoard> {
  // Comments (task 51) are async-collaboration feedback, not design content
  // — never drawn below, and excluded here too so a comment placed off to
  // one side doesn't pad the exported canvas with blank space for something
  // that was never going to appear in it.
  const bounds = boardBounds(board.items.filter((i) => i.type !== "comment"));
  const w = Math.max(1, bounds.x1 - bounds.x0 + PADDING * 2);
  const h = Math.max(1, bounds.y1 - bounds.y0 + PADDING * 2);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.scale(scale, scale);

  ctx.fillStyle = "#dcdcdc"; // matches --canvas
  ctx.fillRect(0, 0, w, h);

  const toCanvas = (x: number, y: number) => ({ x: x - bounds.x0 + PADDING, y: y - bounds.y0 + PADDING });

  for (const item of board.items) {
    if (item.type === "font") loadGoogleFont(item.family);
  }
  try {
    await document.fonts.ready;
  } catch {
    // Best effort: an unloaded font just falls back to a system one below.
  }

  // Render order matches the live canvas (Canvas.tsx's own renderOrder):
  // the board's own item order, last = frontmost — the same order the
  // Layers panel's drag-to-reorder controls.
  for (const item of board.items) {
    const { x, y } = toCanvas(item.x, item.y);
    ctx.textBaseline = "top";

    if (item.type === "section") {
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = "#9a9a9a";
      ctx.lineWidth = 1.5;
      roundRect(ctx, x, y, item.w, item.h, 8);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#5e5e5e";
      ctx.font = "bold 12px -apple-system, sans-serif";
      ctx.fillText(item.name, x, y - 16);
    } else if (item.type === "image") {
      try {
        const img = await loadImageEl(item.src);
        ctx.save();
        ctx.globalAlpha = item.opacity ?? 1;
        const { sx, sy, sw, sh } = cropToSourceRect(item.crop, img.naturalWidth || img.width, img.naturalHeight || img.height);
        ctx.drawImage(img, sx, sy, sw, sh, x, y, item.w, item.h);
        ctx.restore();
      } catch {
        // Skip a broken image rather than failing the whole export.
      }
    } else if (item.type === "note") {
      roundRect(ctx, x, y, item.w, item.h, 6);
      ctx.fillStyle = "#fff8d6";
      ctx.fill();
      ctx.strokeStyle = "#e2d58a";
      ctx.stroke();
      ctx.fillStyle = "#1f1f1f";
      ctx.font = "13px -apple-system, sans-serif";
      wrapText(ctx, item.text || "", item.w - 24).forEach((line, i) => ctx.fillText(line, x + 12, y + 10 + i * 18));
    } else if (item.type === "palette") {
      drawCard(ctx, x, y, item.w, item.h);
      ctx.fillStyle = "#1f1f1f";
      ctx.font = "bold 12px -apple-system, sans-serif";
      ctx.fillText(item.name, x + 14, y + 12);
      const swatchY = y + 34;
      const swatchH = 60;
      const sw = (item.w - 28) / Math.max(1, item.swatches.length);
      item.swatches.forEach((s, i) => {
        ctx.fillStyle = s.hex;
        ctx.fillRect(x + 14 + i * sw, swatchY, sw, swatchH);
      });
      ctx.fillStyle = "#3a3a3a";
      ctx.font = "10px -apple-system, sans-serif";
      item.swatches.forEach((s, i) => ctx.fillText(s.hex.replace("#", ""), x + 14 + i * sw + 4, swatchY + swatchH + 6));
    } else if (item.type === "font") {
      drawCard(ctx, x, y, item.w, item.h);
      ctx.fillStyle = "#6b6b6b";
      ctx.font = "11px -apple-system, sans-serif";
      ctx.fillText(`${item.family} · ${item.role}`, x + 14, y + 10);
      ctx.fillStyle = "#1f1f1f";
      ctx.font = `${item.weight} 26px "${item.family}", -apple-system, sans-serif`;
      wrapText(ctx, board.sampleText, item.w - 28).forEach((line, i) => ctx.fillText(line, x + 14, y + 34 + i * 32));
    } else if (item.type === "shape") {
      roundRect(ctx, x, y, item.w, item.h, 4);
      if (item.filled) {
        ctx.fillStyle = item.fill;
        ctx.fill();
      }
      ctx.strokeStyle = item.stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (item.type === "line") {
      ctx.strokeStyle = item.stroke;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + item.w, y + item.h);
      ctx.stroke();
      if (item.arrow) {
        const angle = Math.atan2(item.h, item.w);
        const size = 10;
        ctx.save();
        ctx.translate(x + item.w, y + item.h);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-size, -size / 2);
        ctx.lineTo(-size, size / 2);
        ctx.closePath();
        ctx.fillStyle = item.stroke;
        ctx.fill();
        ctx.restore();
      }
    } else if (item.type === "text") {
      ctx.fillStyle = "#1f1f1f";
      ctx.font = `${item.fontSize}px -apple-system, sans-serif`;
      wrapText(ctx, item.text || "", item.w).forEach((line, i) => ctx.fillText(line, x, y + i * Math.round(item.fontSize * 1.25)));
    } else if (item.type === "drawing") {
      ctx.fillStyle = item.stroke;
      fillStrokeOutline(ctx, item.points.map((p) => ({ x: x + p.x * item.w, y: y + p.y * item.h })), item.strokeWidth ?? 2.5);
    }
    // item.type === "comment": deliberately skipped — see the comment above
    // boardBounds, a few lines up.
  }

  return { dataUrl: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
}
