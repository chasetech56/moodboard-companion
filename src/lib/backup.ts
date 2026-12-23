// Auto-backup (task 55): thin invoke wrappers around the Rust `backup.rs`
// commands, same shape as src/lib/storage.ts's and src/lib/shelf.ts's own
// wrappers. Desktop-only — the browser preview has no Tauri backend to copy
// files with, so every export here is a no-op/`null` there (same `isDesktop`
// guard used throughout).

import { isDesktop } from "./window";

export type BackupResult = { boardsCopied: number; backedUpAtMs: number };

/** Mirrors ~/Moodboards into `<backupDir>/Moodboards-backup/`. Rejects with
 *  an error message if the folder is unavailable (deleted/unmounted) or was
 *  chosen inside ~/Moodboards. */
export async function runBackup(backupDir: string): Promise<BackupResult | null> {
  if (!isDesktop) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<BackupResult>("run_backup", { backupDir });
}

/** Opens a folder in the file manager — the backup folder's "Reveal in Finder". */
export async function revealPath(path: string): Promise<void> {
  if (!isDesktop) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("reveal_path", { path });
}
