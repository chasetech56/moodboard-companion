// The Shelf: a holding area for images grabbed from outside the app (a
// clipboard copy, or a plain macOS screenshot saved to the Desktop) — see
// src-tauri/src/shelf.rs for the actual capture. This module is just the
// thin wrapper around its Tauri commands/events, same shape as
// src/lib/storage.ts's own invoke wrappers. Entirely desktop-only: the
// browser preview (`npm run dev`) has no Tauri backend to watch anything
// with, so every export here is a no-op/empty result there, same `isDesktop`
// guard used throughout storage.ts.

import { isDesktop } from "./window";

export type ShelfItem = {
  id: string;
  filename: string;
  capturedAt: number;
  source: "clipboard" | "screenshot" | "folder" | "figma";
  /** The page a capture came from — set only when the capture bookmarklet
   *  wrote it alongside the image (see shelf.rs's `poll_clipboard`). */
  sourceUrl?: string;
};

export async function startShelfWatch(): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("start_shelf_watch");
}

export async function stopShelfWatch(): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("stop_shelf_watch");
}

export async function listShelfItems(): Promise<ShelfItem[]> {
  if (!isDesktop) return [];
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ShelfItem[]>("list_shelf_items");
}

export async function loadShelfImage(filename: string): Promise<string | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string | null>("load_shelf_image", { filename });
}

export async function removeShelfItem(id: string): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("remove_shelf_item", { id });
}

export async function clearShelf(): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("clear_shelf");
}

export async function setShelfMaxItems(maxItems: number): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("set_shelf_max_items", { maxItems });
}

/** `folder: null` turns the custom-folder watch back off. */
export async function setShelfWatchFolder(folder: string | null): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("set_shelf_watch_folder", { folder });
}

/** Native folder-picker dialog (`export.rs`'s `choose_folder`), reused here
 *  rather than inventing a Shelf-specific one. */
export async function chooseFolder(title: string): Promise<string | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string | null>("choose_folder", { title });
}

/**
 * Listens for the Rust side's `shelf-changed` event (emitted on every
 * capture, removal or clear) and calls `onChange` with the full current
 * list — mirrors App.tsx's own `listen("toggle-float", …)` pattern. Returns
 * an unlisten function; a no-op one in the browser preview, where there's no
 * event to listen for. Does one `listShelfItems()` call up front so a
 * freshly mounted Shelf panel shows what's already there, not just what
 * changes after it opens.
 */
export function watchShelfChanges(onChange: (items: ShelfItem[]) => void): () => void {
  if (!isDesktop) return () => {};
  let unlisten: (() => void) | undefined;
  let cancelled = false;

  void listShelfItems().then(onChange);
  void import("@tauri-apps/api/event").then(({ listen }) =>
    listen<ShelfItem[]>("shelf-changed", (e) => onChange(e.payload)).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    }),
  );

  return () => {
    cancelled = true;
    unlisten?.();
  };
}
