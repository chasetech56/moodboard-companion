// Named version snapshots (task 52): manual, user-labeled checkpoints of a
// board's own content, saved/listed/restored/deleted via the Rust commands
// in src-tauri/src/snapshots.rs — see that file's own module comment for the
// full design (why each snapshot is its own file, and the known limit around
// a since-deleted image file). Desktop-only, same guard every other disk
// command in this project uses — the browser preview has no Tauri backend
// and no Home screen to open a second board from anyway.

import type { Item, View } from "../types";
import { isDesktop } from "./window";

export type SnapshotSummary = { id: string; name: string; at: number };

export type SnapshotContent = { items: Item[]; sampleText: string; view: View };

/** Saves a new named snapshot of the board's *current on-disk* content —
 *  call `flushSave()` first so it reflects the latest edits, not a stale
 *  copy from mid-debounce (same pattern as `exportBoardPackage`). */
export async function saveSnapshot(folder: string, snapshotId: string, name: string): Promise<SnapshotSummary> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<SnapshotSummary>("save_snapshot", { folder, snapshotId, name });
}

/** Lists a board's snapshots, newest first. */
export async function listSnapshots(folder: string): Promise<SnapshotSummary[]> {
  if (!isDesktop) return [];
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<SnapshotSummary[]>("list_snapshots", { folder });
}

/** Reads one snapshot's full content — null if it's gone (deleted from under you). */
export async function loadSnapshot(folder: string, id: string): Promise<SnapshotContent | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  const raw = await invoke<string | null>("load_snapshot", { folder, id });
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<SnapshotContent>;
  return {
    items: parsed.items ?? [],
    sampleText: parsed.sampleText ?? "",
    view: parsed.view ?? { x: 0, y: 0, zoom: 1 },
  };
}

/** Permanently deletes one snapshot. */
export async function deleteSnapshot(folder: string, id: string): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("delete_snapshot", { folder, id });
}
