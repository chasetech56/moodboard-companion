// Auto-backup (task 55): a one-directional safety copy of every board.
// Local-first stays (no accounts, no sync) — this just means losing a Mac
// doesn't also lose every board. The frontend chooses a backup folder (kept
// in Settings, passed in per call), and mirrors ~/Moodboards into
// <backup-dir>/Moodboards-backup/<slug>/ on a debounce after each save plus a
// manual "Back up now" button. Backup != sync: no merge, no conflict
// resolution, no restore UI here.

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

/// What `run_backup` reports back so the frontend can show "Backed up N
/// boards" and store the timestamp for Settings' "last backup" line.
#[derive(Serialize)]
pub struct BackupResult {
    #[serde(rename = "boardsCopied")]
    boards_copied: usize,
    #[serde(rename = "backedUpAtMs")]
    backed_up_at_ms: u64,
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Copies every file in `src` (one level deep — board folders only ever hold
/// `images/` and `thumbnails/`, both flat) into `dst`, overwriting anything
/// already there. Deliberately never deletes files that aren't in the source:
/// a backup that only ever adds/overwrites is strictly safer than one that
/// prunes, and it's cheaper than remove-then-recopy on every run.
fn copy_all_files(src: &Path, dst: &Path) -> Result<(), String> {
    if !src.is_dir() {
        return Ok(());
    }
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if entry.path().is_file() {
            fs::copy(entry.path(), dst.join(entry.file_name())).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Copies one board folder (board.json + images/ + thumbnails/) into a
/// `Moodboards-backup/<slug>/` destination, overwriting what's there.
fn copy_board_folder(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    fs::copy(src.join("board.json"), dst.join("board.json")).map_err(|e| e.to_string())?;
    for sub in ["images", "thumbnails"] {
        copy_all_files(&src.join(sub), &dst.join(sub))?;
    }
    Ok(())
}

#[tauri::command]
pub fn run_backup(app: AppHandle, backup_dir: String) -> Result<BackupResult, String> {
    run_backup_impl(&app, &backup_dir)
}

fn run_backup_impl(app: &AppHandle, backup_dir: &str) -> Result<BackupResult, String> {
    let backup = PathBuf::from(backup_dir);
    if backup.as_os_str().is_empty() {
        return Err("No backup folder chosen".into());
    }
    let source = crate::storage::moodboards_dir(app)?;

    // Refuse a backup folder that lives inside ~/Moodboards (or is
    // ~/Moodboards itself) — otherwise the backup would sit inside the very
    // tree it mirrors and grow into itself on the next run.
    if backup == source || backup.starts_with(&source) {
        return Err("The backup folder can't be inside ~/Moodboards".into());
    }

    if !source.is_dir() {
        return Ok(BackupResult { boards_copied: 0, backed_up_at_ms: now_ms() });
    }

    let dest_root = backup.join("Moodboards-backup");
    fs::create_dir_all(&dest_root).map_err(|e| e.to_string())?;

    let mut copied = 0usize;
    for entry in fs::read_dir(&source).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if entry.file_name().to_string_lossy() == ".shelf" {
            continue; // the Shelf's capture area, not a board
        }
        let src = entry.path();
        if !src.is_dir() || !src.join("board.json").is_file() {
            continue; // only mirror things that are actually boards
        }
        copy_board_folder(&src, &dest_root.join(entry.file_name()))?;
        copied += 1;
    }

    Ok(BackupResult { boards_copied: copied, backed_up_at_ms: now_ms() })
}

/// Opens a folder in the OS file manager, for Settings' "Reveal in Finder"
/// on the backup folder — same `open`/`explorer`/`xdg-open` shell-out
/// pattern as `reveal_boards_dir` (storage.rs), just for an arbitrary path.
#[tauri::command]
pub fn reveal_path(path: String) -> Result<(), String> {
    reveal_path_impl(&path)
}

#[cfg(target_os = "macos")]
fn reveal_path_impl(path: &str) -> Result<(), String> {
    std::process::Command::new("open").arg(path).status().map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn reveal_path_impl(path: &str) -> Result<(), String> {
    let _ = std::process::Command::new("explorer").arg(path).status();
    Ok(())
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn reveal_path_impl(path: &str) -> Result<(), String> {
    let _ = std::process::Command::new("xdg-open").arg(path).status();
    Ok(())
}
