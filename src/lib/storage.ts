// Disk storage for boards: ~/Moodboards/<slug>/board.json + images/.
// Runtime item.src is normally a data URL (or a remote http(s) URL); the one
// exception is an image whose full resolution hasn't been loaded yet, where
// it's left as the on-disk "images/<file>" path straight out of board.json
// (see loadBoardFromDisk/resolveImageSrc below) until something actually
// needs it at full detail. Only this module (plus the one place in
// store.ts's backfill that already has to reach past it) knows about that
// on-disk form; everywhere else keeps treating item.src as "a src an <img>
// can use", via resolveImageSrc.

import type { Board, ImageItem, Item, WindowMode } from "../types";
import { isDesktop } from "./window";
import { makeThumbnail } from "./thumbnail";
import { imageSize } from "./clipboard";
import { createImage } from "./factory";
import { newId } from "./id";
import { migrateBoard } from "./schema";

const LEGACY_KEY = "moodboard.board.v1";

export function isImageItem(item: Item): item is ImageItem {
  return item.type === "image";
}

/** Whether an image's `src` is still the on-disk path, not yet resolved to a real data URL. */
export function isLazyImageSrc(src: string): boolean {
  return src.startsWith("images/");
}

// Shared across every caller in one session, so panning past the same image
// twice (or extracting its palette after it's already been shown large)
// doesn't re-read the file from disk a second time. Keyed by folder+filename
// since the same filename could theoretically appear under two folders.
const imageCache = new Map<string, Promise<string | null>>();

/** Reads one image's full-resolution original from disk, for `resolveImageSrc` below. */
function loadImage(folder: string, filename: string): Promise<string | null> {
  const key = `${folder}/${filename}`;
  let promise = imageCache.get(key);
  if (!promise) {
    promise = import("@tauri-apps/api/core").then(({ invoke }) => invoke<string | null>("load_image", { folder, filename }));
    imageCache.set(key, promise);
  }
  return promise;
}

/**
 * The real, `<img>`-usable src for an image item: itself, if it's already a
 * data URL or a remote http(s) link, or the actual file read from disk (and
 * cached) if it's still the lazy on-disk path `loadBoardFromDisk` left it as.
 */
export async function resolveImageSrc(folder: string, item: ImageItem): Promise<string | null> {
  if (!isLazyImageSrc(item.src)) return item.src;
  return loadImage(folder, item.src.slice("images/".length));
}

export function loadLegacyBoard(): Board | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return raw ? (JSON.parse(raw) as Board) : null;
  } catch {
    return null;
  }
}

export function clearLegacyBoard(): void {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // Not fatal: the board is already safely on disk by the time this runs.
  }
}

export function slugify(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "untitled-board";
}

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
  "image/bmp": "bmp",
};

function extFromDataUrl(dataUrl: string): string {
  const match = /^data:([^;,]+)/.exec(dataUrl);
  return (match && EXT_BY_MIME[match[1]]) || "png";
}

/** The on-disk filename (under images/ and, as a .jpg, thumbnails/) for an image item. */
export function imageFilename(item: ImageItem): string {
  return `${item.id}.${extFromDataUrl(item.src)}`;
}

type SaveImage = { filename: string; dataBase64: string; thumbnailBase64: string };

async function thumbnailBase64For(item: ImageItem, fullBase64: string): Promise<string> {
  try {
    const dataUrl = await makeThumbnail(item.src);
    return dataUrl.slice(dataUrl.indexOf(",") + 1);
  } catch (err) {
    console.warn(`Could not generate a thumbnail for ${item.name}`, err);
    return fullBase64; // better a full-size "thumbnail" than a broken image
  }
}

/**
 * Saves a board to ~/Moodboards/<slug>/, writing only images not already in
 * `savedImageIds` (each with a generated thumbnail) and removing any image
 * file the board no longer references. Returns the folder name actually
 * used (it can differ from the board's current name if a folder with that
 * name already existed).
 */
export async function saveBoardToDisk(
  board: Board,
  previousFolder: string | null,
  savedImageIds: Set<string>,
): Promise<string> {
  const folder = slugify(board.name);
  const validFilenames: string[] = [];
  const newImages: { filename: string; dataBase64: string; item: ImageItem }[] = [];

  const diskItems = board.items.map((item) => {
    if (!isImageItem(item)) return item;
    if (isLazyImageSrc(item.src)) {
      // Never loaded into memory this session (see resolveImageSrc) — it's
      // already on disk exactly as stored, nothing new to write. Still has
      // to count as valid, or save_board's cleanup would delete the file
      // out from under it for looking unreferenced; thumbSrc still comes
      // out, same as below, so a lazy image doesn't carry a redundant copy
      // of its own thumbnail into board.json.
      validFilenames.push(item.src.slice("images/".length));
      const { thumbSrc, ...rest } = item;
      return rest;
    }
    if (!item.src.startsWith("data:")) return item; // a remote http(s) link — nothing local to track
    const filename = imageFilename(item);
    validFilenames.push(filename);
    if (!savedImageIds.has(item.id)) {
      newImages.push({ filename, dataBase64: item.src.slice(item.src.indexOf(",") + 1), item });
    }
    const { thumbSrc, ...rest } = item; // on-disk JSON stays small; thumbnails live in thumbnails/
    return { ...rest, src: `images/${filename}` };
  });

  const images: SaveImage[] = await Promise.all(
    newImages.map(async ({ filename, dataBase64, item }) => ({
      filename,
      dataBase64,
      thumbnailBase64: await thumbnailBase64For(item, dataBase64),
    })),
  );

  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("save_board", {
    folder,
    previousFolder,
    boardJson: JSON.stringify({ ...board, items: diskItems }, null, 2),
    images,
    validFilenames,
  });
}

/** Backfills a thumbnail for an image saved before thumbnails existed. */
export async function saveThumbnail(folder: string, filename: string, thumbnailDataUrl: string): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("save_thumbnail", { folder, filename, thumbnailBase64: thumbnailDataUrl.slice(thumbnailDataUrl.indexOf(",") + 1) });
}

/** Reads one image's thumbnail from ~/Moodboards/<folder>/, for a Home screen board card. */
export async function loadThumbnail(folder: string, filename: string): Promise<string | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string | null>("load_thumbnail", { folder, filename });
}

export type LoadedBoard = { folder: string; board: Board };

/** Loads one board from ~/Moodboards by its folder name. */
export async function loadBoardFromDisk(folder: string): Promise<LoadedBoard | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  const result = await invoke<{ folder: string; boardJson: string } | null>("load_board", { folder });
  if (!result) return null;
  return { folder: result.folder, board: migrateBoard(JSON.parse(result.boardJson) as Board) };
}

/**
 * Adds one image directly into a board that isn't the one currently open —
 * the Shelf's "Send to another board" (Milanote-style target-board picker,
 * task 47): reads that board's own board.json fresh from disk, appends a new
 * image item, and writes it straight back via the exact same `saveBoardToDisk`
 * every normal edit already goes through. Every existing item's `src` comes
 * back from `loadBoardFromDisk` still in its lazy on-disk `"images/<file>"`
 * form (task 23) — `saveBoardToDisk`'s own mapping already treats that as
 * "already on disk, don't re-upload" and keeps it there untouched, so this
 * never re-writes or risks any file beyond the one new image. The caller
 * (App.tsx's `sendShelfItemToBoard`) already has the target board's own name
 * from the picker itself for its confirmation toast, so this has nothing to
 * return. Throws if the folder doesn't exist (e.g. deleted from Home since
 * the Shelf's board list was last fetched).
 */
export async function appendImageToBoard(folder: string, dataUrl: string, name: string, sourceUrl?: string): Promise<void> {
  const loaded = await loadBoardFromDisk(folder);
  if (!loaded) throw new Error(`Board "${folder}" no longer exists`);
  const natural = await imageSize(dataUrl);

  // Drop it just past the right edge of whatever's already there (or near
  // the origin for an empty board) — simple and predictable, same spirit as
  // `viewCenter()` picking where a paste/drop lands on the currently open
  // board, just without a live viewport to center on here.
  const images = loaded.board.items.filter(isImageItem);
  const maxRight = loaded.board.items.reduce((m, it) => Math.max(m, it.x + it.w), 0);
  const minTop = images.length ? Math.min(...images.map((it) => it.y)) : 100;
  const item = createImage(loaded.board.items.length ? maxRight + 40 : 100, minTop, dataUrl, name, natural);
  if (sourceUrl) item.sourceUrl = sourceUrl;

  await saveBoardToDisk({ ...loaded.board, items: [...loaded.board.items, item] }, loaded.folder, new Set());
}

export type BoardSummary = {
  folder: string;
  name: string;
  imageCount: number;
  paletteCount: number;
  fontCount: number;
  modifiedMs: number;
  lastMode: WindowMode;
  /** On-disk filename of the first image item, for a Home board card's preview (null if there isn't one). */
  thumbFile: string | null;
  /** Searchable board content for Home's search box — see `matchBoard` in Home.tsx. */
  notes: string[];
  colors: string[];
  fonts: string[];
  images: string[];
  sections: string[];
  tags: string[];
  comments: string[];
  texts: string[];
};

/** Lists every board under ~/Moodboards, newest first, for the Home screen. */
export async function listBoardsFromDisk(): Promise<BoardSummary[]> {
  if (!isDesktop) return [];
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<BoardSummary[]>("list_boards");
}

/** The given name, or "<name> 2", "<name> 3", … until its slug is free. */
export function uniqueBoardName(existingFolders: string[], base: string): string {
  if (!existingFolders.includes(slugify(base))) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!existingFolders.includes(slugify(candidate))) return candidate;
  }
}

/** The absolute ~/Moodboards path, for the Settings screen's Storage section. */
export async function getBoardsDir(): Promise<string | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("get_boards_dir");
}

/** Opens ~/Moodboards in Finder. */
export async function revealBoardsDir(): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("reveal_boards_dir");
}

/**
 * "Save As": copies a board's whole folder (board.json, images/,
 * thumbnails/) to a new one under `newName`, leaving the source board
 * completely untouched. `newFolder` should be `slugify(newName)` — the
 * caller picks it (the same way `uniqueBoardName`/`slugify` already decide a
 * brand-new board's folder) so this module doesn't need a second place that
 * knows the slugging rule. Returns the folder actually used, in case of a
 * last-second collision.
 *
 * Gives the duplicate a fresh `board.id` (item ids are left untouched, same
 * as before) — a duplicate is a new, independently-editable document from
 * this moment on, not the same one under a new name, and a future sync layer
 * keyed by `board.id` needs that distinction to exist from the start rather
 * than discovering two "documents" sharing one id only once it matters.
 */
export async function duplicateBoardOnDisk(sourceFolder: string, newFolder: string, newName: string): Promise<string> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("duplicate_board", { sourceFolder, newFolder, newName, newBoardId: newId() });
}

/**
 * "Import board package…": shows a native Open dialog restricted to
 * `.zip`, then extracts whatever the user picked into a brand-new,
 * collision-checked folder under ~/Moodboards — the counterpart to
 * `exportBoardPackage` (lib/export.ts). Returns `null` if the user
 * cancelled the dialog, or a full `BoardSummary` for the imported board
 * (so Home can show an accurate card immediately, same shape `list_boards`
 * already returns) and the caller can open it immediately — the same
 * "create and open" treatment every other board-creation path in Home
 * already gets (New board, from a template, Save As).
 *
 * All of the actual unzip/validate/rename work (and regenerating a fresh
 * `board.id`, same reasoning as `duplicateBoardOnDisk` above — an imported
 * package becomes a new, independent local document) happens in
 * `import_board_package` (package.rs); this is just the dialog plus one
 * IPC call.
 */
export async function importBoardPackage(): Promise<BoardSummary | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  const zipPath = await invoke<string | null>("choose_open_file", { title: "Import board package", extension: "zip" });
  if (!zipPath) return null;
  return invoke<BoardSummary>("import_board_package", { zipPath, newBoardId: newId() });
}

/** Permanently deletes a board's whole folder. Irreversible — callers confirm with the user first. */
export async function deleteBoardFromDisk(folder: string): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("delete_board", { folder });
}
