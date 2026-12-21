// Named version snapshots (task 52): manual, user-labeled checkpoints of a
// board's own content (items/sampleText/view) that persist across sessions —
// distinct from both the in-memory undo stack (which resets every time a
// board is reopened, per task 3's own note) and from autosave (continuous
// and unlabeled). Local groundwork for collaboration, from the same
// shortlist task 49/50/51 already drew from: a labeled point in time to
// compare against or roll back to is useful on its own, and is also exactly
// the kind of checkpoint a future real-time sync/merge layer would want.
//
// Each snapshot is its own small JSON file under <folder>/snapshots/<id>.json
// — not inlined into board.json, so the board's own primary file (read on
// every single board open) doesn't grow with however many snapshots have
// piled up. `save_board`'s own image/thumbnail cleanup pass (storage.rs)
// only ever scans `images/`/`thumbnails/` by name, never touches another
// subdirectory, so a `snapshots/` folder living alongside them is never at
// risk of being swept up by it; a board rename (which renames the whole
// folder) carries snapshots along for the same reason, and `duplicate_board`
// deliberately does NOT copy a `snapshots/` directory (only `images`/
// `thumbnails`) — a duplicated board is a new, independent document (task
// 49's own reasoning for why it gets a fresh `board.id`), so its version
// history starts fresh rather than inheriting the source's.
//
// A snapshot does NOT copy any image/thumbnail files — an item's `src` is
// stored exactly as board.json already has it (an on-disk `"images/<file>"`
// path, same as the live board uses once an image is saved), referencing
// the same `images/` folder every snapshot and the live board share, rather
// than keeping its own copy. Known, accepted limit: if an image is later
// removed from the board and a subsequent save's cleanup deletes its
// now-unreferenced file, restoring an older snapshot that still points at it
// will show a broken image for that one item — the exact same risk the
// in-memory undo stack already carries for a saved board, just persisted
// across sessions instead of being lost on reload. Copying every referenced
// image into each snapshot would close this but meaningfully bloats disk
// usage for a board with many large images and several snapshots; not
// attempted — not worth the cost for what's meant to be a lightweight,
// frequent "save a checkpoint" action.

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;

use crate::storage::moodboards_dir;

#[derive(Serialize)]
pub struct SnapshotSummary {
    id: String,
    name: String,
    at: u64,
}

fn snapshots_dir_at(base: &Path, folder: &str) -> PathBuf {
    base.join(folder).join("snapshots")
}

fn save_snapshot_impl(base: &Path, folder: &str, snapshot_id: &str, name: &str) -> Result<SnapshotSummary, String> {
    let board_path = base.join(folder).join("board.json");
    let raw = fs::read_to_string(&board_path).map_err(|e| e.to_string())?;
    let board: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;

    let at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis() as u64;

    let snapshot = serde_json::json!({
        "id": snapshot_id,
        "name": name,
        "at": at,
        "items": board.get("items").cloned().unwrap_or_else(|| serde_json::json!([])),
        "sampleText": board.get("sampleText").cloned().unwrap_or_else(|| serde_json::json!("")),
        "view": board.get("view").cloned().unwrap_or_else(|| serde_json::json!({ "x": 0, "y": 0, "zoom": 1 })),
    });

    let dir = snapshots_dir_at(base, folder);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{snapshot_id}.json"));
    let text = serde_json::to_string(&snapshot).map_err(|e| e.to_string())?;
    fs::write(&path, text).map_err(|e| e.to_string())?;

    Ok(SnapshotSummary { id: snapshot_id.to_string(), name: name.to_string(), at })
}

fn list_snapshots_impl(base: &Path, folder: &str) -> Result<Vec<SnapshotSummary>, String> {
    let dir = snapshots_dir_at(base, folder);
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(&dir) else {
        return Ok(out); // no snapshots/ yet — not an error, just none taken
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let Ok(raw) = fs::read_to_string(&path) else { continue };
        let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw) else { continue };
        let id = value.get("id").and_then(|v| v.as_str());
        let name = value.get("name").and_then(|v| v.as_str());
        let at = value.get("at").and_then(|v| v.as_u64());
        if let (Some(id), Some(name), Some(at)) = (id, name, at) {
            out.push(SnapshotSummary { id: id.to_string(), name: name.to_string(), at });
        }
    }
    out.sort_by(|a, b| b.at.cmp(&a.at));
    Ok(out)
}

fn load_snapshot_impl(base: &Path, folder: &str, id: &str) -> Option<String> {
    fs::read_to_string(snapshots_dir_at(base, folder).join(format!("{id}.json"))).ok()
}

fn delete_snapshot_impl(base: &Path, folder: &str, id: &str) -> Result<(), String> {
    let path = snapshots_dir_at(base, folder).join(format!("{id}.json"));
    if path.is_file() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Saves a new named snapshot of the board's *current on-disk* content. The
/// frontend calls `flushSave()` first (same pattern as task 50's package
/// export) so this always reads a just-written board.json, not a stale copy
/// from mid-edit. `snapshot_id` is generated by the frontend (`newId()`) —
/// same "ids come from TypeScript, Rust just writes what it's given"
/// convention task 49 already established for `duplicate_board`'s id.
#[tauri::command]
pub fn save_snapshot(app: AppHandle, folder: String, snapshot_id: String, name: String) -> Result<SnapshotSummary, String> {
    save_snapshot_impl(&moodboards_dir(&app)?, &folder, &snapshot_id, &name)
}

/// Lists a board's snapshots, newest first. Reads each file just enough to
/// pull `id`/`name`/`at` (not the full `items` array) — cheap even with
/// several snapshots on a board with many images, same "parse once, pull a
/// few fields" idea as `summarize_board_folder` (storage.rs).
#[tauri::command]
pub fn list_snapshots(app: AppHandle, folder: String) -> Result<Vec<SnapshotSummary>, String> {
    list_snapshots_impl(&moodboards_dir(&app)?, &folder)
}

/// Returns one snapshot's full content (items/sampleText/view) as a raw JSON
/// string, parsed by the frontend — same "Rust just moves bytes" shape as
/// `load_board`'s own `board_json` field.
#[tauri::command]
pub fn load_snapshot(app: AppHandle, folder: String, id: String) -> Result<Option<String>, String> {
    Ok(load_snapshot_impl(&moodboards_dir(&app)?, &folder, &id))
}

/// Permanently deletes one snapshot. A no-op (not an error) if it's already gone.
#[tauri::command]
pub fn delete_snapshot(app: AppHandle, folder: String, id: String) -> Result<(), String> {
    delete_snapshot_impl(&moodboards_dir(&app)?, &folder, &id)
}
