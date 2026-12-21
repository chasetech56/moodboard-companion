// Ties the board/palette renderers to the Rust save-dialog and file-write
// commands. Every export asks the user where to save via a native dialog —
// there's no fixed "exports" folder.

import type { Board, PaletteItem } from "../types";
import { isDesktop } from "./window";
import { renderBoardToPng } from "./boardRender";
import { renderBoardToHtml } from "./htmlExport";
import { buildAseFile } from "./ase";
import { paletteAsCss } from "./color";
import { isImageItem, isLazyImageSrc, resolveImageSrc } from "./storage";

/**
 * A board export wants every image at full resolution regardless of what's
 * currently loaded in memory — unlike the canvas (which happily shows a
 * thumbnail for a small or not-yet-needed image), a saved PNG/PDF is judged
 * on its own, with nothing left to upgrade later. Resolves any still-lazy
 * image first (a no-op for one that's already loaded, or for the browser
 * preview, which never has a lazy image to begin with).
 */
async function withResolvedImages(board: Board, folder: string): Promise<Board> {
  const items = await Promise.all(
    board.items.map(async (item) => {
      if (!isImageItem(item) || !isLazyImageSrc(item.src)) return item;
      const src = await resolveImageSrc(folder, item);
      return src ? { ...item, src } : item;
    }),
  );
  return { ...board, items };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function textToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

function dataUrlToBase64(dataUrl: string): string {
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

function safeFilenamePart(name: string): string {
  return name.trim() || "Untitled";
}

/** Shows a native Save As dialog, then writes `base64` there. Returns false if cancelled. */
async function saveBase64(title: string, defaultName: string, base64: string): Promise<boolean> {
  if (!isDesktop) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  const path = await invoke<string | null>("choose_save_path", { title, defaultName });
  if (!path) return false;
  await invoke("write_export_file", { path, base64Data: base64 });
  return true;
}

/** Shows a native Save As dialog, then writes `pngBase64` there as a single-page PDF. Returns false if cancelled. */
async function savePngAsPdf(title: string, defaultName: string, pngBase64: string): Promise<boolean> {
  if (!isDesktop) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  const path = await invoke<string | null>("choose_save_path", { title, defaultName });
  if (!path) return false;
  await invoke("write_png_as_pdf", { path, pngBase64 });
  return true;
}

export async function exportBoardAsPng(board: Board, folder: string, scale?: number): Promise<boolean> {
  const { dataUrl } = await renderBoardToPng(await withResolvedImages(board, folder), scale);
  return saveBase64("Export board as PNG", `${safeFilenamePart(board.name)}.png`, dataUrlToBase64(dataUrl));
}

export async function exportBoardAsPdf(board: Board, folder: string, scale?: number): Promise<boolean> {
  const { dataUrl } = await renderBoardToPng(await withResolvedImages(board, folder), scale);
  return savePngAsPdf("Export board as PDF", `${safeFilenamePart(board.name)}.pdf`, dataUrlToBase64(dataUrl));
}

/**
 * Exports a read-only, self-contained HTML "view" of the board — real DOM
 * (selectable/findable text, full-resolution images), no script and nothing
 * editable, for sharing with someone who shouldn't need the app itself. See
 * htmlExport.ts's own module comment for why there's no separate "read-only
 * PDF": opening this file and using the browser's own Print -> Save as PDF
 * already covers that, with better fidelity than a from-scratch HTML-to-PDF
 * pipeline here could manage.
 */
export async function exportBoardAsHtml(board: Board, folder: string): Promise<boolean> {
  const html = renderBoardToHtml(await withResolvedImages(board, folder));
  return saveBase64("Export board as HTML (view only)", `${safeFilenamePart(board.name)}.html`, textToBase64(html));
}

export async function exportPaletteAsAse(palette: PaletteItem): Promise<boolean> {
  const bytes = buildAseFile(palette.name, palette.swatches.map((s) => s.hex));
  return saveBase64("Export palette as ASE", `${safeFilenamePart(palette.name)}.ase`, bytesToBase64(bytes));
}

export async function exportPaletteAsCssFile(palette: PaletteItem): Promise<boolean> {
  const css = paletteAsCss(palette.name, palette.swatches.map((s) => s.hex));
  return saveBase64("Export palette as CSS", `${safeFilenamePart(palette.name)}.css`, textToBase64(css));
}

export async function exportPaletteAsJson(palette: PaletteItem): Promise<boolean> {
  const json = JSON.stringify({ name: palette.name, swatches: palette.swatches }, null, 2);
  return saveBase64("Export palette as JSON", `${safeFilenamePart(palette.name)}.json`, textToBase64(json));
}

/**
 * Exports a board as a single `.zip` "package" — its whole on-disk folder
 * (board.json, images/, thumbnails/), exactly as it sits right now, for a
 * manual hand-off to another person or machine (task 50's groundwork for
 * eventual online collaboration, not a sync feature itself). Unlike
 * exportBoardAsPng/Pdf above, this never touches in-memory item data or
 * lazy images at all — `export_board_package` (package.rs) just zips the
 * real folder, which already has every image as a real file regardless of
 * this session's own lazy-loading state (task 23).
 *
 * `flushSave` is awaited first so the archive reflects the latest edits
 * rather than a stale on-disk copy from up to 400ms ago (the autosave
 * debounce) — see its own doc comment in store.ts for the one narrow race
 * this still doesn't close.
 */
export async function exportBoardPackage(folder: string, boardName: string, flushSave: () => Promise<void>): Promise<boolean> {
  if (!isDesktop) return false;
  await flushSave();
  const { invoke } = await import("@tauri-apps/api/core");
  const destZipPath = await invoke<string | null>("choose_save_path", {
    title: "Export board package",
    defaultName: `${safeFilenamePart(boardName)}.zip`,
  });
  if (!destZipPath) return false;
  await invoke("export_board_package", { folder, destZipPath });
  return true;
}
