// Export/import a board as a single shareable "package" file (a .zip of its
// whole folder — board.json, images/, thumbnails/) — for a manual hand-off
// to another person or another machine, ahead of (and as groundwork for)
// real online sync. Shells out to each platform's own zip/unzip tool rather
// than adding a zip-handling crate: unlike this project's other hand-rolled
// binary formats (ase.rs's ASE writer, export.rs's fallback PDF writer),
// the zip format's own compression/CRC/central-directory bookkeeping is
// involved enough that a battle-tested system tool is the safer choice, and
// one already ships on every platform this app targets, same "shell out to
// what's already there" pattern as osascript/sips/curl/zenity/PowerShell
// elsewhere in this project.
//
// Import relies on the OS unzip tool's own standard zip-slip protections
// (refusing/sanitizing a `../`-escaping entry) rather than a from-scratch
// zip parser double-checking every entry path itself — the same level of
// trust this project already places in every other native tool it shells
// out to (sips, curl, osascript), not a new, weaker standard just for this.

use crate::storage::{moodboards_dir, summarize_board_folder, BoardSummary};
use std::fs;
use std::path::Path;
use tauri::AppHandle;

/// Zips a board's whole folder (as it stands on disk right now — the
/// frontend flushes any pending autosave first) to `dest_zip_path`, which
/// the user already chose via a native Save dialog.
#[tauri::command]
pub fn export_board_package(app: AppHandle, folder: String, dest_zip_path: String) -> Result<(), String> {
    let base = moodboards_dir(&app)?;
    let source_dir = base.join(&folder);
    if !source_dir.join("board.json").is_file() {
        return Err("Board not found".into());
    }
    zip_dir(&source_dir, Path::new(&dest_zip_path))
}

/// Imports a `.zip` board package the user picked via a native Open dialog:
/// extracts it into a private temp staging directory first (never directly
/// into ~/Moodboards), confirms it actually contains a board.json, then
/// moves it into a freshly-chosen, collision-checked folder under
/// ~/Moodboards — the same numeric-suffix collision handling
/// `duplicate_board` (storage.rs) already uses for its own destination
/// folder. `new_board_id` is a fresh id the frontend generates via the
/// existing `newId()` (same as `duplicate_board`'s own `new_board_id`) —
/// an imported package becomes a new, independent local document, so it
/// gets a new `board.id`; item ids inside it are left exactly as they were.
/// Returns a full `BoardSummary` (via `summarize_board_folder`, the same
/// function `list_boards` uses) so Home can show an accurate card right
/// away — correct counts/search fields, not a blank one waiting on the next
/// full board-list refresh.
#[tauri::command]
pub fn import_board_package(app: AppHandle, zip_path: String, new_board_id: String) -> Result<BoardSummary, String> {
    let base = moodboards_dir(&app)?;
    let staging = std::env::temp_dir().join(format!(
        "moodboard-import-{}-{}",
        std::process::id(),
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos()
    ));
    fs::create_dir_all(&staging).map_err(|e| e.to_string())?;

    if let Err(e) = extract_zip(&zip_path, &staging) {
        let _ = fs::remove_dir_all(&staging);
        return Err(e);
    }

    let board_json_path = staging.join("board.json");
    if !board_json_path.is_file() {
        let _ = fs::remove_dir_all(&staging);
        return Err("This doesn't look like a Moodboard package — no board.json was found inside it.".into());
    }

    let raw = match fs::read_to_string(&board_json_path) {
        Ok(raw) => raw,
        Err(e) => {
            let _ = fs::remove_dir_all(&staging);
            return Err(e.to_string());
        }
    };
    let mut value: serde_json::Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(e) => {
            let _ = fs::remove_dir_all(&staging);
            return Err(format!("This package's board.json isn't valid: {e}"));
        }
    };
    let name = value.get("name").and_then(|v| v.as_str()).unwrap_or("Imported board").to_string();
    value["id"] = serde_json::Value::String(new_board_id);
    if let Err(e) = fs::write(&board_json_path, value.to_string()) {
        let _ = fs::remove_dir_all(&staging);
        return Err(e.to_string());
    }

    let mut dest_folder = basic_slug(&name);
    let mut dest_dir = base.join(&dest_folder);
    let mut n = 2;
    while dest_dir.exists() {
        dest_folder = format!("{dest_folder}-{n}");
        dest_dir = base.join(&dest_folder);
        n += 1;
    }

    let copy_result = copy_dir_recursive(&staging, &dest_dir);
    let _ = fs::remove_dir_all(&staging);
    if let Err(e) = copy_result {
        let _ = fs::remove_dir_all(&dest_dir);
        return Err(e);
    }

    summarize_board_folder(&dest_dir).ok_or_else(|| "Imported, but couldn't read the new board back".to_string())
}

/// A plain, dependency-free slugify (lowercase, non-alphanumeric runs become
/// one '-', leading/trailing '-' trimmed) — mirrors `src/lib/storage.ts`'s
/// `slugify` closely enough for this one job. Every *other* folder-naming
/// decision in this app is made in TypeScript and handed to Rust as an
/// already-chosen folder name (see `duplicate_board`'s own doc comment);
/// this is the one exception, since the name to slug only exists once Rust
/// has already extracted and read the zip's own board.json — there's no
/// frontend round-trip to hand it back without a second IPC call for what's
/// otherwise a single, atomic "import this file" action.
fn basic_slug(name: &str) -> String {
    let mut out = String::new();
    let mut last_dash = false;
    for ch in name.to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let trimmed = out.trim_matches('-');
    if trimmed.is_empty() { "board".to_string() } else { trimmed.to_string() }
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let dest_path = dst.join(entry.file_name());
        if path.is_dir() {
            copy_dir_recursive(&path, &dest_path)?;
        } else {
            fs::copy(&path, &dest_path).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn zip_dir(source_dir: &Path, dest_zip: &Path) -> Result<(), String> {
    let output = std::process::Command::new("zip")
        .args(["-r", "-X", "-q"])
        .arg(dest_zip)
        .arg(".")
        .current_dir(source_dir)
        .output()
        .map_err(|e| format!("Couldn't run 'zip': {e}"))?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn extract_zip(zip_path: &str, dest_dir: &Path) -> Result<(), String> {
    let output = std::process::Command::new("unzip")
        .args(["-o", "-q"])
        .arg(zip_path)
        .arg("-d")
        .arg(dest_dir)
        .output()
        .map_err(|e| format!("Couldn't run 'unzip': {e}"))?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    Ok(())
}

/// Windows has no `zip`/`unzip` on PATH by default, but every Windows 10+
/// install has PowerShell's `Compress-Archive`/`Expand-Archive` cmdlets
/// (built into PowerShell 5.0+, no extra install) — same "shell out to
/// what's already there" choice as `export.rs`'s own Windows dialog
/// fallbacks.
#[cfg(target_os = "windows")]
fn ps_quote(s: &str) -> String {
    s.replace('\'', "''")
}

#[cfg(target_os = "windows")]
fn run_powershell(script: &str) -> Result<(), String> {
    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn zip_dir(source_dir: &Path, dest_zip: &Path) -> Result<(), String> {
    let script = format!(
        "Compress-Archive -Path (Join-Path '{src}' '*') -DestinationPath '{dest}' -Force",
        src = ps_quote(source_dir.to_str().ok_or("invalid source path")?),
        dest = ps_quote(dest_zip.to_str().ok_or("invalid destination path")?),
    );
    run_powershell(&script)
}

#[cfg(target_os = "windows")]
fn extract_zip(zip_path: &str, dest_dir: &Path) -> Result<(), String> {
    let script = format!(
        "Expand-Archive -Path '{zip}' -DestinationPath '{dest}' -Force",
        zip = ps_quote(zip_path),
        dest = ps_quote(dest_dir.to_str().ok_or("invalid destination path")?),
    );
    run_powershell(&script)
}

