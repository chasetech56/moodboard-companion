// The "Shelf": a holding area for images grabbed from outside the app —
// something copied (e.g. right-click → Copy Image on Pinterest) or a plain
// macOS screenshot (⌘⇧4, saved to the Desktop by default) — so a designer
// can collect several reference images while browsing, then come back to
// the app and drop the ones they want onto a board. Off by default (a
// Settings toggle, `allow-start-shelf-watch`/`allow-stop-shelf-watch`); only
// active while explicitly turned on, never silently reading the clipboard.
//
// Lives in its own `~/Moodboards/.shelf/` folder (images/ + manifest.json),
// a sibling of every board's own folder but dot-prefixed so `list_boards`
// (storage.rs) — which only ever looks for a `board.json` inside a folder —
// skips it automatically; nothing there had to change.

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

/// Oldest items are dropped once the shelf exceeds this — it's meant to hold
/// "what you grabbed a minute ago while browsing," not an unbounded archive.
/// The *default*; Settings → Shelf can override it (`ShelfState.max_items`).
const DEFAULT_MAX_SHELF_ITEMS: usize = 24;
/// How often the background loop checks the clipboard/Desktop. Cheap enough
/// to run indefinitely (a clipboard image hash compare, one small directory
/// listing) without this needing to feel "realtime."
const POLL_INTERVAL_MS: u64 = 1500;

#[derive(Serialize, Deserialize, Clone)]
pub struct ShelfItem {
    id: String,
    filename: String,
    #[serde(rename = "capturedAt")]
    captured_at: u64,
    source: String, // "clipboard" | "screenshot" | "folder"
    /// The page a capture came from — set only when the capture bookmarklet
    /// (`lib/bookmarklet.ts`) wrote a plain-text URL to the clipboard
    /// alongside the image, in the same copy. Carried through to whichever
    /// board the item lands on (`ImageItem.sourceUrl`, task 47).
    #[serde(rename = "sourceUrl", skip_serializing_if = "Option::is_none")]
    source_url: Option<String>,
}

/// Shared across the background loop and the start/stop commands via Tauri's
/// managed state. `last_desktop_scan`/`last_clip_hash` double as "what have
/// we already accounted for" so turning watching on doesn't immediately
/// re-capture whatever was already sitting on the clipboard or Desktop
/// before this session — only things that change *after* that point count.
pub struct ShelfState {
    pub active: AtomicBool,
    last_desktop_scan: Mutex<u64>,
    last_clip_hash: Mutex<Option<u64>>,
    /// Configurable cap (Settings → Shelf), read fresh on every `push_item`
    /// rather than a plain constant.
    max_items: Mutex<usize>,
    /// A second, user-chosen folder to watch — unlike the Desktop scan
    /// (screenshot-filename-pattern only), this one treats *any* new image
    /// file in it as a capture. `None` (default) means "not watching one."
    custom_folder: Mutex<Option<PathBuf>>,
    last_custom_scan: Mutex<u64>,
}

impl ShelfState {
    pub fn new() -> Self {
        Self {
            active: AtomicBool::new(false),
            last_desktop_scan: Mutex::new(0),
            last_clip_hash: Mutex::new(None),
            max_items: Mutex::new(DEFAULT_MAX_SHELF_ITEMS),
            custom_folder: Mutex::new(None),
            last_custom_scan: Mutex::new(0),
        }
    }
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// A cheap, collision-safe-enough-for-this id: nanosecond timestamps don't
/// repeat across ticks 1.5s apart, so no UUID crate needed for one more
/// single-use id generator.
fn new_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("shelf-{nanos}")
}

fn shelf_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    Ok(home.join("Moodboards").join(".shelf"))
}

fn manifest_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(shelf_dir(app)?.join("manifest.json"))
}

fn read_manifest(app: &AppHandle) -> Vec<ShelfItem> {
    let Ok(path) = manifest_path(app) else { return Vec::new() };
    let Ok(raw) = fs::read_to_string(&path) else { return Vec::new() };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn write_manifest(app: &AppHandle, items: &[ShelfItem]) -> Result<(), String> {
    let dir = shelf_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let json = serde_json::to_string(items).map_err(|e| e.to_string())?;
    fs::write(manifest_path(app)?, json).map_err(|e| e.to_string())
}

fn mime_for(filename: &str) -> &'static str {
    if filename.to_lowercase().ends_with(".png") {
        "image/png"
    } else {
        "image/jpeg"
    }
}

/// Appends a new item, trims to `MAX_SHELF_ITEMS` (deleting the oldest
/// file(s) too, not just dropping them from the list), persists, and emits
/// `shelf-changed` with the full updated list so an open Shelf panel updates
/// live with no polling needed on the frontend side.
fn push_item(app: &AppHandle, state: &ShelfState, filename: String, source: &str, source_url: Option<String>) {
    let mut items = read_manifest(app);
    items.push(ShelfItem {
        id: new_id(),
        filename,
        captured_at: now_millis(),
        source: source.to_string(),
        source_url,
    });
    let cap = *state.max_items.lock().unwrap();
    while items.len() > cap {
        let removed = items.remove(0);
        if let Ok(dir) = shelf_dir(app) {
            let _ = fs::remove_file(dir.join("images").join(&removed.filename));
        }
    }
    if write_manifest(app, &items).is_ok() {
        let _ = app.emit("shelf-changed", &items);
    }
}

/// Ingests an image received over the localhost plugin channel (task 56's
/// Figma plugin, plugin_server.rs) into the Shelf — the same place clipboard/
/// screenshot captures land, so the user picks it up from the Shelf panel
/// exactly like any other capture. Unlike the background watch loop (which is
/// deliberately gated behind the Settings "watch" toggle), this is an
/// explicit, user-initiated "Send to Moodboard" and is always allowed.
pub fn ingest_external_image(app: &AppHandle, bytes: &[u8], source: &str) -> Result<(), String> {
    let dir = shelf_dir(app)?;
    let images_dir = dir.join("images");
    fs::create_dir_all(&images_dir).map_err(|e| e.to_string())?;
    let filename = format!("{}.png", new_id());
    fs::write(images_dir.join(&filename), bytes).map_err(|e| e.to_string())?;
    let state = app.state::<ShelfState>();
    push_item(app, &state, filename, source, None);
    Ok(())
}

fn encode_rgba_to_png(width: u32, height: u32, rgba: &[u8]) -> Result<Vec<u8>, String> {
    let mut buf = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut buf, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder.write_header().map_err(|e| e.to_string())?;
        writer.write_image_data(rgba).map_err(|e| e.to_string())?;
    }
    Ok(buf)
}

/// One clipboard check: if there's an image on the clipboard and its bytes
/// differ from the last one we saw, save it and record it. Silently does
/// nothing if the clipboard holds no image, or reading it fails — a failed
/// read here (e.g. another app briefly owns the pasteboard) should never
/// crash or spam errors on what is, by design, an invisible background loop.
fn poll_clipboard(app: &AppHandle, state: &ShelfState) {
    let Ok(mut clipboard) = arboard::Clipboard::new() else { return };
    let Ok(image) = clipboard.get_image() else { return };

    let mut hasher = DefaultHasher::new();
    image.bytes.hash(&mut hasher);
    let hash = hasher.finish();
    {
        let mut last = state.last_clip_hash.lock().unwrap();
        if *last == Some(hash) {
            return; // same image as last tick — not a new copy
        }
        *last = Some(hash);
    }

    let Ok(png_bytes) = encode_rgba_to_png(image.width as u32, image.height as u32, &image.bytes) else { return };
    let Ok(dir) = shelf_dir(app) else { return };
    let images_dir = dir.join("images");
    if fs::create_dir_all(&images_dir).is_err() {
        return;
    }
    let filename = format!("{}.png", new_id());
    if fs::write(images_dir.join(&filename), &png_bytes).is_err() {
        return;
    }
    // The capture bookmarklet (`lib/bookmarklet.ts`) writes the page URL as a
    // second, plain-text representation of the *same* clipboard write
    // (`navigator.clipboard.write` with both an "image/png" and a "text/
    // plain" entry in one ClipboardItem) — an OS clipboard can hold several
    // representations of one copy, and macOS's NSPasteboard (what `arboard`
    // reads through) returns all of them from the same copy. Read it right
    // alongside the image, on this same tick, so it's unambiguously "the URL
    // that came with *this* image" rather than some unrelated text that
    // happened to be on the clipboard earlier. Only trusted if it actually
    // looks like a URL — an ordinary image copy (no bookmarklet involved)
    // might still have old, unrelated text sitting in the clipboard's text
    // slot, which should never be mistaken for a source link.
    let source_url = clipboard
        .get_text()
        .ok()
        .map(|t| t.trim().to_string())
        .filter(|t| t.starts_with("http://") || t.starts_with("https://"));
    push_item(app, state, filename, "clipboard", source_url);
}

/// macOS's default screenshot location and filename conventions
/// ("Screenshot YYYY-MM-DD at H.MM.SS AM.png" on Catalina+, "Screen Shot …"
/// on older macOS). If the user has customized their screenshot save
/// location (`defaults write com.apple.screencapture location`), this won't
/// see those — same "ship the common case, flag the gap" choice as
/// `fonts.rs`'s font-directory scan.
#[cfg(target_os = "macos")]
fn poll_desktop_screenshots(app: &AppHandle, state: &ShelfState) {
    let since = *state.last_desktop_scan.lock().unwrap();
    let Ok(home) = app.path().home_dir() else { return };
    let Ok(entries) = fs::read_dir(home.join("Desktop")) else { return };

    let mut found: Vec<(SystemTime, PathBuf)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
        if !(name.starts_with("Screenshot ") || name.starts_with("Screen Shot ")) {
            continue;
        }
        let ext_ok = matches!(
            path.extension().and_then(|e| e.to_str()).map(|e| e.to_lowercase()).as_deref(),
            Some("png") | Some("jpg") | Some("jpeg")
        );
        if !ext_ok {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        let Ok(modified) = meta.modified() else { continue };
        let modified_ms = modified.duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
        if modified_ms <= since {
            continue; // already accounted for on an earlier tick
        }
        found.push((modified, path));
    }
    // Oldest first, so several screenshots taken in a burst land in the
    // shelf in the order they were actually taken.
    found.sort_by_key(|(t, _)| *t);

    let Ok(dir) = shelf_dir(app) else { return };
    let images_dir = dir.join("images");
    for (_, src_path) in found {
        if fs::create_dir_all(&images_dir).is_err() {
            continue;
        }
        let ext = src_path.extension().and_then(|e| e.to_str()).unwrap_or("png");
        let filename = format!("{}.{ext}", new_id());
        // Copy, never move/delete — this is someone else's Desktop file, not
        // ours to take away (same caution `duplicate_board` takes with a
        // board's own folder).
        if fs::copy(&src_path, images_dir.join(&filename)).is_ok() {
            push_item(app, state, filename, "screenshot", None);
        }
    }

    *state.last_desktop_scan.lock().unwrap() = now_millis();
}

/// GNOME (the default desktop on Ubuntu/Fedora/most mainstream distros)
/// saves screenshots to `~/Pictures/Screenshots` by default, named
/// "Screenshot from YYYY-MM-DD HH-MM-SS.png"; KDE's Spectacle instead saves
/// to `~/Pictures` directly, named "Screenshot_YYYYMMDD_HHMMSS.png". Both
/// directories are scanned, matching either filename convention — same
/// "ship the common case(s), flag the gap" choice the macOS version already
/// makes for a customized save location. A desktop environment that uses
/// neither (or a customized save path) simply isn't covered, same honest
/// limitation as every platform's screenshot-location guess.
#[cfg(target_os = "linux")]
fn poll_desktop_screenshots(app: &AppHandle, state: &ShelfState) {
    let since = *state.last_desktop_scan.lock().unwrap();
    let Ok(home) = app.path().home_dir() else { return };
    let dirs = [home.join("Pictures/Screenshots"), home.join("Pictures")];

    let mut found: Vec<(SystemTime, PathBuf)> = Vec::new();
    for dir in &dirs {
        let Ok(entries) = fs::read_dir(dir) else { continue };
        for entry in entries.flatten() {
            let path = entry.path();
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
            if !(name.starts_with("Screenshot from ") || name.starts_with("Screenshot_")) {
                continue;
            }
            let ext_ok = matches!(
                path.extension().and_then(|e| e.to_str()).map(|e| e.to_lowercase()).as_deref(),
                Some("png") | Some("jpg") | Some("jpeg")
            );
            if !ext_ok {
                continue;
            }
            let Ok(meta) = entry.metadata() else { continue };
            let Ok(modified) = meta.modified() else { continue };
            let modified_ms = modified.duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
            if modified_ms <= since {
                continue;
            }
            found.push((modified, path));
        }
    }
    found.sort_by_key(|(t, _)| *t);

    let Ok(dir) = shelf_dir(app) else { return };
    let images_dir = dir.join("images");
    for (_, src_path) in found {
        if fs::create_dir_all(&images_dir).is_err() {
            continue;
        }
        let ext = src_path.extension().and_then(|e| e.to_str()).unwrap_or("png");
        let filename = format!("{}.{ext}", new_id());
        if fs::copy(&src_path, images_dir.join(&filename)).is_ok() {
            push_item(app, state, filename, "screenshot", None);
        }
    }

    *state.last_desktop_scan.lock().unwrap() = now_millis();
}

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
fn poll_desktop_screenshots(_app: &AppHandle, _state: &ShelfState) {}

/// A second, user-chosen watched folder (Settings → Shelf) — unlike
/// `poll_desktop_screenshots`, this treats *any* new image file in it as a
/// capture (no "Screenshot …" filename requirement), since a folder someone
/// explicitly pointed the app at could be fed by anything — a phone sync, a
/// browser's download folder, etc. Cross-platform: unlike the Desktop scan,
/// nothing here is macOS-specific.
fn poll_custom_folder(app: &AppHandle, state: &ShelfState) {
    let Some(folder) = state.custom_folder.lock().unwrap().clone() else { return };
    let since = *state.last_custom_scan.lock().unwrap();
    let Ok(entries) = fs::read_dir(&folder) else { return };

    let mut found: Vec<(SystemTime, PathBuf)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let ext_ok = matches!(
            path.extension().and_then(|e| e.to_str()).map(|e| e.to_lowercase()).as_deref(),
            Some("png") | Some("jpg") | Some("jpeg") | Some("gif") | Some("webp")
        );
        if !ext_ok {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        let Ok(modified) = meta.modified() else { continue };
        let modified_ms = modified.duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
        if modified_ms <= since {
            continue;
        }
        found.push((modified, path));
    }
    found.sort_by_key(|(t, _)| *t);

    let Ok(dir) = shelf_dir(app) else { return };
    let images_dir = dir.join("images");
    for (_, src_path) in found {
        if fs::create_dir_all(&images_dir).is_err() {
            continue;
        }
        let ext = src_path.extension().and_then(|e| e.to_str()).unwrap_or("png");
        let filename = format!("{}.{ext}", new_id());
        if fs::copy(&src_path, images_dir.join(&filename)).is_ok() {
            push_item(app, state, filename, "folder", None);
        }
    }

    *state.last_custom_scan.lock().unwrap() = now_millis();
}

/// Spawned once at startup (see `lib.rs`); checks `state.active` every tick
/// and does real work only while it's true, rather than being started/
/// stopped as a task — simpler than tracking whether a task is already
/// running across repeated start/stop commands.
pub async fn run_watch_loop(app: AppHandle) {
    loop {
        tokio::time::sleep(std::time::Duration::from_millis(POLL_INTERVAL_MS)).await;
        let state = app.state::<ShelfState>();
        if !state.active.load(Ordering::SeqCst) {
            continue;
        }
        poll_clipboard(&app, &state);
        poll_desktop_screenshots(&app, &state);
        poll_custom_folder(&app, &state);
    }
}

/// Turns watching on. Seeds both "already seen" markers to *now* first, so
/// enabling it doesn't immediately sweep in whatever was already on the
/// clipboard or already sitting on the Desktop before this was turned on —
/// only what changes after this point counts.
#[tauri::command]
pub fn start_shelf_watch(state: tauri::State<ShelfState>) -> Result<(), String> {
    if let Ok(mut clipboard) = arboard::Clipboard::new() {
        if let Ok(image) = clipboard.get_image() {
            let mut hasher = DefaultHasher::new();
            image.bytes.hash(&mut hasher);
            *state.last_clip_hash.lock().unwrap() = Some(hasher.finish());
        }
    }
    *state.last_desktop_scan.lock().unwrap() = now_millis();
    *state.last_custom_scan.lock().unwrap() = now_millis();
    state.active.store(true, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn stop_shelf_watch(state: tauri::State<ShelfState>) -> Result<(), String> {
    state.active.store(false, Ordering::SeqCst);
    Ok(())
}

/// Settings → Shelf's item-cap slider. Trims immediately (not just on the
/// next capture) so lowering the cap has visible, immediate effect.
#[tauri::command]
pub fn set_shelf_max_items(app: AppHandle, state: tauri::State<ShelfState>, max_items: usize) -> Result<(), String> {
    *state.max_items.lock().unwrap() = max_items.max(1);
    let mut items = read_manifest(&app);
    let mut changed = false;
    while items.len() > max_items.max(1) {
        let removed = items.remove(0);
        if let Ok(dir) = shelf_dir(&app) {
            let _ = fs::remove_file(dir.join("images").join(&removed.filename));
        }
        changed = true;
    }
    if changed {
        write_manifest(&app, &items)?;
        let _ = app.emit("shelf-changed", &items);
    }
    Ok(())
}

/// Settings → Shelf's "watch a custom folder" picker. `folder: None` turns
/// it back off. Seeds `last_custom_scan` to *now* when turning a folder on
/// while watching is already active, same "don't sweep in what's already
/// there" caution `start_shelf_watch` takes.
#[tauri::command]
pub fn set_shelf_watch_folder(state: tauri::State<ShelfState>, folder: Option<String>) -> Result<(), String> {
    *state.custom_folder.lock().unwrap() = folder.map(PathBuf::from);
    *state.last_custom_scan.lock().unwrap() = now_millis();
    Ok(())
}

#[tauri::command]
pub fn list_shelf_items(app: AppHandle) -> Vec<ShelfItem> {
    read_manifest(&app)
}

/// Reads one shelf image as a data URL, for the Shelf panel's thumbnails —
/// same shape as `storage.rs`'s `load_image`/`load_thumbnail`.
#[tauri::command]
pub fn load_shelf_image(app: AppHandle, filename: String) -> Result<Option<String>, String> {
    let dir = shelf_dir(&app)?;
    let Ok(bytes) = fs::read(dir.join("images").join(&filename)) else {
        return Ok(None);
    };
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(Some(format!("data:{};base64,{encoded}", mime_for(&filename))))
}

/// Removes one shelf item — either because it was just placed on a board (so
/// it shouldn't also linger in the shelf) or because the user dismissed it.
#[tauri::command]
pub fn remove_shelf_item(app: AppHandle, id: String) -> Result<(), String> {
    let mut items = read_manifest(&app);
    if let Some(pos) = items.iter().position(|i| i.id == id) {
        let removed = items.remove(pos);
        if let Ok(dir) = shelf_dir(&app) {
            let _ = fs::remove_file(dir.join("images").join(&removed.filename));
        }
    }
    write_manifest(&app, &items)?;
    let _ = app.emit("shelf-changed", &items);
    Ok(())
}

#[tauri::command]
pub fn clear_shelf(app: AppHandle) -> Result<(), String> {
    if let Ok(dir) = shelf_dir(&app) {
        let _ = fs::remove_dir_all(dir.join("images"));
    }
    write_manifest(&app, &[])?;
    let _ = app.emit("shelf-changed", &Vec::<ShelfItem>::new());
    Ok(())
}
