// Builds a self-contained, read-only HTML "view" of a board — for sharing
// with someone who doesn't have (or shouldn't need) the app itself. Unlike
// boardRender.ts's PNG/PDF (a flattened picture), this is real DOM: text
// stays selectable and findable with the browser's own Cmd+F, a hex value or
// a note's wording can be copied, and every image is a real <img> at full
// resolution. It's fully static on purpose — no script, no event handlers,
// nothing editable — so "read only" is true by construction, not by
// convention. No PDF equivalent is generated here: this file is already a
// real, paginated document once opened, and every browser's own
// Print -> Save as PDF already turns it into one, with better text/metrics
// fidelity than this project could get from a from-scratch HTML-to-PDF
// pipeline (no bundled Chromium/Skia, and the project's existing
// `sips`-based PDF export is a flattened image, not a text document anyway).

import type { Board, Item } from "../types";
import { boardBounds } from "./boardRender";
import { cropImageStyle } from "./crop";
import { strokeOutlinePath } from "./drawing";

const PADDING = 48;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** The same triangular arrowhead boardRender.ts draws with the Canvas 2D API
 *  (translate to the line's end point, rotate to its angle), expressed as an
 *  SVG <polygon>'s points instead. */
function arrowheadPoints(w: number, h: number, size = 10): string {
  const angle = Math.atan2(h, w);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotate = (px: number, py: number) => [w + px * cos - py * sin, h + px * sin + py * cos];
  const [x1, y1] = rotate(-size, -size / 2);
  const [x2, y2] = rotate(-size, size / 2);
  return `${w},${h} ${x1},${y1} ${x2},${y2}`;
}

function itemInnerHtml(item: Item, sampleText: string): string {
  switch (item.type) {
    case "section":
      return (
        `<div style="position:absolute;inset:0;border:1.5px dashed #9a9a9a;border-radius:8px;"></div>` +
        `<div style="position:absolute;top:-20px;left:0;font-size:12px;font-weight:600;color:#5e5e5e;white-space:nowrap;">${esc(item.name)}</div>`
      );
    case "image": {
      const style = cropImageStyle(item.crop);
      return (
        `<div style="position:absolute;inset:0;overflow:hidden;border-radius:10px;">` +
        `<img src="${item.src}" alt="${esc(item.name)}" style="position:absolute;width:${style.width};height:${style.height};left:${style.left};top:${style.top};opacity:${item.opacity ?? 1};" />` +
        `</div>`
      );
    }
    case "note":
      return `<div style="position:absolute;inset:0;border-radius:6px;padding:12px;overflow:auto;white-space:pre-wrap;font-size:13px;background:${item.bg ?? "#fff8d6"};border:1px solid ${item.border ?? "#e2d58a"};">${esc(item.text || "")}</div>`;
    case "palette": {
      const swatchWidth = 100 / Math.max(1, item.swatches.length);
      const swatches = item.swatches.map((s) => `<div style="flex:0 0 ${swatchWidth}%;background:${s.hex};"></div>`).join("");
      const labels = item.swatches
        .map((s) => `<span style="flex:0 0 ${swatchWidth}%;">${esc(s.hex.replace("#", ""))}</span>`)
        .join("");
      return (
        `<div style="position:absolute;inset:0;overflow:hidden;background:#fff;border:1px solid #bdbdbd;border-radius:10px;">` +
        `<p style="margin:0;padding:12px 14px 0;font-size:12px;font-weight:600;">${esc(item.name)}</p>` +
        `<div style="display:flex;height:60px;margin-top:10px;">${swatches}</div>` +
        `<div style="display:flex;font-size:10px;color:#3a3a3a;padding:4px 14px 10px;">${labels}</div>` +
        `</div>`
      );
    }
    case "font": {
      const fontStyle = [
        `font-family:"${item.family.replace(/"/g, "'")}", -apple-system, sans-serif`,
        `font-weight:${item.weight}`,
        item.italic ? "font-style:italic" : "",
        item.letterSpacing != null ? `letter-spacing:${item.letterSpacing}em` : "",
        item.lineHeight != null ? `line-height:${item.lineHeight}` : "",
      ]
        .filter(Boolean)
        .join(";");
      return (
        `<div style="position:absolute;inset:0;overflow:hidden;background:#fff;border:1px solid #bdbdbd;border-radius:10px;">` +
        `<p style="margin:0;padding:12px 14px 0;font-size:11px;color:#6b6b6b;">${esc(item.family)} · ${esc(item.role)}</p>` +
        `<p style="margin:0;padding:8px 14px 14px;font-size:26px;overflow:auto;white-space:pre-wrap;${fontStyle}">${esc(sampleText)}</p>` +
        `</div>`
      );
    }
    case "shape":
      return `<div style="position:absolute;inset:0;border-radius:4px;border:2px solid ${item.stroke};${item.filled ? `background:${item.fill};` : ""}"></div>`;
    case "line": {
      const arrow = item.arrow ? `<polygon points="${arrowheadPoints(item.w, item.h)}" fill="${item.stroke}" />` : "";
      return (
        `<svg width="${item.w}" height="${item.h}" style="position:absolute;top:0;left:0;overflow:visible;">` +
        `<line x1="0" y1="0" x2="${item.w}" y2="${item.h}" stroke="${item.stroke}" stroke-width="2.5" />${arrow}` +
        `</svg>`
      );
    }
    case "text":
      return `<div style="position:absolute;inset:0;font-size:${item.fontSize}px;white-space:pre-wrap;overflow:auto;">${esc(item.text || "")}</div>`;
    case "drawing": {
      const d = strokeOutlinePath(
        item.points.map((p) => ({ x: p.x * item.w, y: p.y * item.h })),
        item.strokeWidth ?? 2.5,
      );
      return d
        ? `<svg width="${item.w}" height="${item.h}" style="position:absolute;top:0;left:0;overflow:visible;"><path d="${d}" fill="${item.stroke}" /></svg>`
        : "";
    }
    case "comment":
      return ""; // Excluded below, before this is ever reached — see renderBoardToHtml.
  }
}

/**
 * Renders `board` (with every image already resolved to a usable `src` —
 * see `withResolvedImages` in lib/export.ts) to a single, self-contained
 * HTML document string. Comments are excluded, matching boardRender.ts's own
 * PNG/PDF treatment (task 51: a comment is feedback about the board, not
 * part of it).
 */
export function renderBoardToHtml(board: Board): string {
  const items = board.items.filter((i) => i.type !== "comment");
  const bounds = boardBounds(items);
  const width = Math.max(1, bounds.x1 - bounds.x0 + PADDING * 2);
  const height = Math.max(1, bounds.y1 - bounds.y0 + PADDING * 2);

  const itemsHtml = items
    .map((item, index) => {
      const x = item.x - bounds.x0 + PADDING;
      const y = item.y - bounds.y0 + PADDING;
      return `<div style="position:absolute;left:${x}px;top:${y}px;width:${item.w}px;height:${item.h}px;z-index:${index};">${itemInnerHtml(item, board.sampleText)}</div>`;
    })
    .join("\n");

  const exportedAt = new Date().toLocaleString();

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(board.name)} — view only</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #f3f3f3; color: #1f1f1f; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  .view-header { padding: 14px 20px; background: #ffffff; border-bottom: 1px solid #e2e2e2; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; position: sticky; top: 0; }
  .view-header h1 { font-size: 15px; margin: 0; font-weight: 600; }
  .view-header .meta { font-size: 12px; color: #8a8a8a; }
  .board-canvas { position: relative; background: #dcdcdc; }
</style>
</head>
<body>
  <div class="view-header">
    <h1>${esc(board.name)}</h1>
    <span class="meta">Read-only export from Moodboard Companion · exported ${esc(exportedAt)}</span>
  </div>
  <div class="board-canvas" style="width:${width}px;height:${height}px;">
${itemsHtml}
  </div>
</body>
</html>
`;
}
