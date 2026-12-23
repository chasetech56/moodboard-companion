// Board storage on disk: each board lives in ~/Moodboards/<slug>/, with
// board.json, an images/ folder (full-resolution originals) and a
// thumbnails/ folder (small previews, same filenames, for the canvas, Dock
// and Home so 200+ images stay smooth to pan/drag/zoom past). The frontend
// generates thumbnails (it already has a decoder: the browser's own <img>
// and <canvas>); this module only reads and writes the files.

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
pub struct SaveImage {
    filename: String,
    #[serde(rename = "dataBase64")]
    data_base64: String,
    #[serde(rename = "thumbnailBase64")]
    thumbnail_base64: String,
}

#[derive(Serialize)]
pub struct LoadedBoard {
    folder: String,
    #[serde(rename = "boardJson")]
    board_json: String,
}

#[derive(Serialize)]
pub struct BoardSummary {
    folder: String,
    name: String,
    #[serde(rename = "imageCount")]
    image_count: usize,
    #[serde(rename = "paletteCount")]
    palette_count: usize,
    #[serde(rename = "fontCount")]
    font_count: usize,
    #[serde(rename = "modifiedMs")]
    modified_ms: u64,
    #[serde(rename = "lastMode")]
    last_mode: String,
    #[serde(rename = "thumbFile")]
    thumb_file: Option<String>,
    /// Searchable board content, for Home's search box (see `list_boards`
    /// below) — kept as separate categories, not one blob, so the UI can
    /// say *where* a match came from ("Note: ...", a color, a font).
    notes: Vec<String>,
    colors: Vec<String>,
    fonts: Vec<String>,
    images: Vec<String>,
    sections: Vec<String>,
    tags: Vec<String>,
    comments: Vec<String>,
    texts: Vec<String>,
}

pub(crate) fn moodboards_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    Ok(home.join("Moodboards"))
}

/// The absolute path to ~/Moodboards, for the Settings screen's "Storage" section.
#[tauri::command]
pub fn get_boards_dir(app: AppHandle) -> Result<String, String> {
    Ok(moodboards_dir(&app)?.to_string_lossy().to_string())
}

/// Opens ~/Moodboards in Finder. Shells out to `open` (always present on
/// macOS) rather than a dialog/shell plugin — same "native tool over a
/// Tauri plugin" choice as `curl`/`osascript` elsewhere in this project.
#[tauri::command]
pub fn reveal_boards_dir(app: AppHandle) -> Result<(), String> {
    reveal_boards_dir_impl(&app)
}

#[cfg(target_os = "macos")]
fn reveal_boards_dir_impl(app: &AppHandle) -> Result<(), String> {
    let dir = moodboards_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::process::Command::new("open").arg(&dir).status().map_err(|e| e.to_string())?;
    Ok(())
}

/// `explorer` opens a given folder in File Explorer, same role as macOS's
/// `open` above — its exit code is unreliable (it often reports non-zero
/// even on a normal open), so the status isn't checked, same as every other
/// "best-effort, UI-only" shell-out in this project.
#[cfg(target_os = "windows")]
fn reveal_boards_dir_impl(app: &AppHandle) -> Result<(), String> {
    let dir = moodboards_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let _ = std::process::Command::new("explorer").arg(&dir).status();
    Ok(())
}

/// `xdg-open` is the freedesktop.org standard for "open this with whatever
/// the user's desktop environment considers the default handler" — for a
/// directory, that's always its file manager, same role as `open`/`explorer`
/// above. Ships on every mainstream Linux desktop (GNOME, KDE, XFCE, etc.),
/// so no GTK/KDE-specific fallback is needed here the way `export.rs`'s
/// dialogs need one.
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn reveal_boards_dir_impl(app: &AppHandle) -> Result<(), String> {
    let dir = moodboards_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let _ = std::process::Command::new("xdg-open").arg(&dir).status();
    Ok(())
}

fn mime_from_filename(filename: &str) -> &'static str {
    let ext = filename.rsplit('.').next().unwrap_or("").to_lowercase();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        _ => "application/octet-stream",
    }
}

/// Thumbnails are always generated as JPEG by the frontend (one predictable
/// decode path, and photos/screenshots don't need a lossless/alpha format at
/// preview size), regardless of the original's extension.
fn thumb_filename(original_filename: &str) -> String {
    match original_filename.rsplit_once('.') {
        Some((stem, _)) => format!("{stem}.jpg"),
        None => format!("{original_filename}.jpg"),
    }
}

fn write_if_absent(path: &Path, base64_data: &str) -> Result<(), String> {
    if path.exists() {
        return Ok(());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_data.as_bytes())
        .map_err(|e| e.to_string())?;
    fs::write(path, bytes).map_err(|e| e.to_string())
}

/// Writes any new images (and their thumbnails) and board.json for a board
/// into ~/Moodboards/<folder>/, renaming the board's existing folder first if
/// its name changed. Returns the folder name actually used.
#[tauri::command]
pub fn save_board(
    app: AppHandle,
    folder: String,
    previous_folder: Option<String>,
    board_json: String,
    images: Vec<SaveImage>,
    valid_filenames: Vec<String>,
) -> Result<String, String> {
    let base = moodboards_dir(&app)?;
    fs::create_dir_all(&base).map_err(|e| e.to_string())?;

    let mut folder = folder;
    if let Some(previous) = previous_folder {
        if previous != folder {
            let previous_path = base.join(&previous);
            let next_path = base.join(&folder);
            if previous_path.is_dir() && !next_path.exists() {
                fs::rename(&previous_path, &next_path).map_err(|e| e.to_string())?;
            } else if previous_path.is_dir() {
                // A folder with the new name already exists: keep saving under
                // the old one rather than risk overwriting it.
                folder = previous;
            }
        }
    }

    let board_dir = base.join(&folder);
    let images_dir = board_dir.join("images");
    let thumbs_dir = board_dir.join("thumbnails");
    fs::create_dir_all(&images_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&thumbs_dir).map_err(|e| e.to_string())?;

    for image in images {
        write_if_absent(&images_dir.join(&image.filename), &image.data_base64)?;
        write_if_absent(&thumbs_dir.join(thumb_filename(&image.filename)), &image.thumbnail_base64)?;
    }

    // Remove image/thumbnail files no longer referenced by the board (deleted items).
    let valid_thumb_filenames: Vec<String> = valid_filenames.iter().map(|f| thumb_filename(f)).collect();
    for (dir, valid) in [(&images_dir, &valid_filenames), (&thumbs_dir, &valid_thumb_filenames)] {
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if !valid.contains(&name) {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
    }

    fs::write(board_dir.join("board.json"), board_json).map_err(|e| e.to_string())?;

    Ok(folder)
}

/// Writes (or backfills) just one thumbnail file, for an image that was
/// saved before thumbnails existed. `filename` is the image's own on-disk
/// filename (as in `images/`), same as `save_board` takes. Skipped if the
/// thumbnail is already there.
#[tauri::command]
pub fn save_thumbnail(app: AppHandle, folder: String, filename: String, thumbnail_base64: String) -> Result<(), String> {
    let base = moodboards_dir(&app)?;
    let thumbs_dir = base.join(&folder).join("thumbnails");
    fs::create_dir_all(&thumbs_dir).map_err(|e| e.to_string())?;
    write_if_absent(&thumbs_dir.join(thumb_filename(&filename)), &thumbnail_base64)
}

/// Reads one thumbnail file as a data URL, for the Home screen's board
/// cards. `filename` is the image's own on-disk filename, same as above.
#[tauri::command]
pub fn load_thumbnail(app: AppHandle, folder: String, filename: String) -> Result<Option<String>, String> {
    let base = moodboards_dir(&app)?;
    let path = base.join(&folder).join("thumbnails").join(thumb_filename(&filename));
    let Ok(bytes) = fs::read(&path) else {
        return Ok(None);
    };
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(Some(format!("data:image/jpeg;base64,{encoded}")))
}

/// Reads one image's full-resolution original as a data URL, on demand.
/// `load_board` no longer inflates every image eagerly (see
/// `inflate_thumbnails`) — this is what resolves a still-lazy
/// `"images/<file>"` src into the real thing, called from the frontend only
/// once something actually needs full detail (shown large on the canvas,
/// exported, or has its colors extracted). `filename` is the image's own
/// on-disk filename, same as `load_thumbnail`.
#[tauri::command]
pub fn load_image(app: AppHandle, folder: String, filename: String) -> Result<Option<String>, String> {
    let base = moodboards_dir(&app)?;
    let path = base.join(&folder).join("images").join(&filename);
    let Ok(bytes) = fs::read(&path) else {
        return Ok(None);
    };
    let mime = mime_from_filename(&filename);
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(Some(format!("data:{mime};base64,{encoded}")))
}

/// Pulls the text/colors/fonts/filenames a board's items carry, for Home's
/// search box. A standalone function (rather than inline in `list_boards`)
/// so it can be unit-tested against a hand-built `items` array without
/// needing a real `AppHandle`/board.json on disk.
type SearchFields = (Vec<String>, Vec<String>, Vec<String>, Vec<String>, Vec<String>, Vec<String>, Vec<String>, Vec<String>);

fn extract_search_fields(items: Option<&Vec<serde_json::Value>>) -> SearchFields {
    let mut notes = Vec::new();
    let mut colors = Vec::new();
    let mut fonts = Vec::new();
    let mut images = Vec::new();
    let mut sections = Vec::new();
    let mut tags = Vec::new();
    let mut comments = Vec::new();
    let mut texts = Vec::new();
    if let Some(items) = items {
        for it in items {
            // `tags` lives on every item type (ItemBase, not a per-type
            // field), so it's collected once here rather than inside the
            // per-type match arms below.
            if let Some(item_tags) = it.get("tags").and_then(|v| v.as_array()) {
                for t in item_tags {
                    if let Some(t) = t.as_str() {
                        tags.push(t.to_string());
                    }
                }
            }
            match it.get("type").and_then(|t| t.as_str()) {
                Some("note") => {
                    if let Some(t) = it.get("text").and_then(|v| v.as_str()) {
                        if !t.trim().is_empty() {
                            notes.push(t.to_string());
                        }
                    }
                }
                Some("palette") => {
                    if let Some(swatches) = it.get("swatches").and_then(|v| v.as_array()) {
                        for s in swatches {
                            if let Some(hex) = s.get("hex").and_then(|v| v.as_str()) {
                                colors.push(hex.to_string());
                            }
                        }
                    }
                }
                Some("font") => {
                    if let Some(f) = it.get("family").and_then(|v| v.as_str()) {
                        fonts.push(f.to_string());
                    }
                }
                Some("image") => {
                    if let Some(n) = it.get("name").and_then(|v| v.as_str()) {
                        images.push(n.to_string());
                    }
                }
                Some("section") => {
                    if let Some(n) = it.get("name").and_then(|v| v.as_str()) {
                        sections.push(n.to_string());
                    }
                }
                Some("comment") => {
                    if let Some(t) = it.get("text").and_then(|v| v.as_str()) {
                        if !t.trim().is_empty() {
                            comments.push(t.to_string());
                        }
                    }
                }
                Some("text") => {
                    if let Some(t) = it.get("text").and_then(|v| v.as_str()) {
                        if !t.trim().is_empty() {
                            texts.push(t.to_string());
                        }
                    }
                }
                _ => {}
            }
        }
    }
    (notes, colors, fonts, images, sections, tags, comments, texts)
}

/// Parses one board folder's board.json into a `BoardSummary` (counts,
/// thumbnail, search fields), or `None` if the folder doesn't actually
/// contain a board or its JSON doesn't parse. Factored out of `list_boards`
/// below (which calls this once per folder under ~/Moodboards) so
/// `import_board_package` (package.rs) can build the exact same complete
/// summary for one freshly-imported folder, instead of Home showing a
/// blank/zeroed card for it until the next full board-list refresh.
pub(crate) fn summarize_board_folder(path: &Path) -> Option<BoardSummary> {
    let board_path = path.join("board.json");
    if !board_path.is_file() {
        return None;
    }
    let raw = fs::read_to_string(&board_path).ok()?;
    let value: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let name = value
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Untitled board")
        .to_string();
    let items = value.get("items").and_then(|v| v.as_array());
    let count_of = |item_type: &str| {
        items
            .map(|a| a.iter().filter(|it| it.get("type").and_then(|t| t.as_str()) == Some(item_type)).count())
            .unwrap_or(0)
    };
    let image_count = count_of("image");
    let palette_count = count_of("palette");
    let font_count = count_of("font");

    // Searchable content for Home's search box — extracted here since this
    // function already parses board.json anyway (for the counts above), so
    // pulling a few more strings out costs nothing extra. Not deduped/
    // trimmed beyond what's below: these are short lists (one board's own
    // notes/colors/fonts/image names), not a search index.
    let (notes, colors, fonts, images, sections, tags, comments, texts) = extract_search_fields(items);

    let last_mode = value
        .get("lastMode")
        .and_then(|v| v.as_str())
        .unwrap_or("board")
        .to_string();
    let thumb_file = items
        .and_then(|a| a.iter().find(|it| it.get("type").and_then(|t| t.as_str()) == Some("image")))
        .and_then(|it| it.get("src").and_then(|s| s.as_str()))
        .and_then(|s| s.strip_prefix("images/"))
        .map(|s| s.to_string());
    let modified_ms = fs::metadata(&board_path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis() as u64);
    let folder = path.file_name()?.to_string_lossy().to_string();
    Some(BoardSummary {
        folder,
        name,
        image_count,
        palette_count,
        font_count,
        modified_ms,
        last_mode,
        thumb_file,
        notes,
        colors,
        fonts,
        images,
        sections,
        tags,
        comments,
        texts,
    })
}

/// Lists every board under ~/Moodboards for the Home screen, newest first.
#[tauri::command]
pub fn list_boards(app: AppHandle) -> Result<Vec<BoardSummary>, String> {
    let base = moodboards_dir(&app)?;
    if !base.is_dir() {
        return Ok(Vec::new());
    }

    let mut boards = Vec::new();
    for entry in fs::read_dir(&base).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if let Some(summary) = summarize_board_folder(&entry.path()) {
            boards.push(summary);
        }
    }

    boards.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
    Ok(boards)
}

/// Loads one board by its folder name, inflating each image's `thumbSrc`
/// (small, cheap) so the canvas/Dock/Home have something to paint
/// immediately. `src` itself is deliberately left as its on-disk
/// "images/<file>" path rather than a full data URL — a board with hundreds
/// of large originals used to pay to decode and base64 every single one of
/// them on every open, whether or not anything on screen actually needed it
/// yet. The frontend resolves a still-lazy `src` into the real thing on
/// demand, one image at a time, via `load_image` — see
/// `src/lib/storage.ts`'s `resolveImageSrc`.
#[tauri::command]
pub fn load_board(app: AppHandle, folder: String) -> Result<Option<LoadedBoard>, String> {
    let base = moodboards_dir(&app)?;
    let board_path = base.join(&folder).join("board.json");
    if !board_path.is_file() {
        return Ok(None);
    }

    let raw = fs::read_to_string(&board_path).map_err(|e| e.to_string())?;
    let mut value: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let board_dir = base.join(&folder);
    inflate_thumbnails(&mut value, &board_dir.join("thumbnails"));

    Ok(Some(LoadedBoard {
        folder,
        board_json: value.to_string(),
    }))
}

/// "Save As": copies a board's whole folder (board.json, images/,
/// thumbnails/) to a new folder under a new name, leaving the source board
/// completely untouched. `new_folder` is the slug the frontend already chose
/// (via the same `uniqueBoardName`/slugify logic a brand-new board uses); if
/// a folder under that name still exists by the time this runs (a stale
/// listing, two duplicates started back to back), a numeric suffix is
/// appended rather than overwriting it, the same caution `save_board`'s own
/// rename-collision handling already takes. Item ids are left as they are —
/// they only ever need to be unique within their own board, which a copy
/// still is. The board's own top-level `id` is *not* left as-is, unlike item
/// ids — `new_board_id` (a fresh UUID the frontend generates, same as every
/// other id in this app) replaces it, since a duplicate is a new,
/// independently-editable document from this point on, not the same one
/// under a new name; a future sync layer keyed by `board.id` needs that
/// distinction from the start.
#[tauri::command]
pub fn duplicate_board(
    app: AppHandle,
    source_folder: String,
    new_folder: String,
    new_name: String,
    new_board_id: String,
) -> Result<String, String> {
    let base = moodboards_dir(&app)?;
    let source_dir = base.join(&source_folder);
    let board_path = source_dir.join("board.json");
    if !board_path.is_file() {
        return Err("Source board not found".into());
    }

    let mut dest_folder = new_folder;
    let mut dest_dir = base.join(&dest_folder);
    let mut n = 2;
    while dest_dir.exists() {
        dest_folder = format!("{dest_folder}-{n}");
        dest_dir = base.join(&dest_folder);
        n += 1;
    }
    fs::create_dir_all(&dest_dir).map_err(|e| e.to_string())?;

    for sub in ["images", "thumbnails"] {
        let src_sub = source_dir.join(sub);
        if !src_sub.is_dir() {
            continue;
        }
        let dest_sub = dest_dir.join(sub);
        fs::create_dir_all(&dest_sub).map_err(|e| e.to_string())?;
        for entry in fs::read_dir(&src_sub).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            if entry.path().is_file() {
                fs::copy(entry.path(), dest_sub.join(entry.file_name())).map_err(|e| e.to_string())?;
            }
        }
    }

    let raw = fs::read_to_string(&board_path).map_err(|e| e.to_string())?;
    let mut value: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    value["name"] = serde_json::Value::String(new_name);
    value["id"] = serde_json::Value::String(new_board_id);
    fs::write(dest_dir.join("board.json"), value.to_string()).map_err(|e| e.to_string())?;

    Ok(dest_folder)
}

/// Deletes a board's whole folder (board.json, images/, thumbnails/) — for
/// the Home screen's per-card Delete button. Requires a `board.json` inside
/// the target folder first, so this can only ever remove something that is
/// actually a board, never an arbitrary path the frontend happened to pass.
/// Irreversible; the frontend confirms with the user before calling this.
#[tauri::command]
pub fn delete_board(app: AppHandle, folder: String) -> Result<(), String> {
    let dir = moodboards_dir(&app)?.join(&folder);
    if !dir.join("board.json").is_file() {
        return Err("Not a board folder".into());
    }
    fs::remove_dir_all(&dir).map_err(|e| e.to_string())
}

fn inflate_thumbnails(value: &mut serde_json::Value, thumbs_dir: &Path) {
    let Some(items) = value.get_mut("items").and_then(|v| v.as_array_mut()) else {
        return;
    };
    for item in items {
        if item.get("type").and_then(|t| t.as_str()) != Some("image") {
            continue;
        }
        let Some(src) = item.get("src").and_then(|s| s.as_str()).map(str::to_owned) else {
            continue;
        };
        let Some(filename) = src.strip_prefix("images/").map(str::to_owned) else {
            continue;
        };
        // Boards saved before thumbnails existed just won't have this file
        // yet; the frontend backfills it (now fetching the full image first
        // via `load_image`, since it has no decoded bytes in memory to make
        // a thumbnail from any more) and `thumbSrc` stays unset until then.
        if let Ok(bytes) = fs::read(thumbs_dir.join(thumb_filename(&filename))) {
            let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
            item["thumbSrc"] = serde_json::Value::String(format!("data:image/jpeg;base64,{encoded}"));
        }
    }
}
