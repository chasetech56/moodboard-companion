// Fonts for the font inspector: installed system fonts (read straight from
// each font file's name table with ttf-parser — no OS font API, so this
// stays easy to port to Windows/Linux later) and the Google Fonts catalog
// (fetched once via `curl`, not a new HTTP crate).
//
// Both lists report each family's *real* weights and whether it has an
// italic face, not just the name — the font inspector used to always offer
// a flat 100-900 weight slider regardless of whether the selected font
// actually had those weights (most don't; a lot of display/script fonts
// ship exactly one weight).

use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

#[derive(Serialize, Deserialize, Clone)]
pub struct FontFamilyMeta {
    family: String,
    weights: Vec<u16>,
    #[serde(rename = "hasItalic")]
    has_italic: bool,
}

type FamilyMap = HashMap<String, (BTreeSet<u16>, bool)>;

fn collect_faces_in_file(bytes: &[u8], out: &mut FamilyMap) {
    let font_count = ttf_parser::fonts_in_collection(bytes).unwrap_or(1);
    for index in 0..font_count {
        let Ok(face) = ttf_parser::Face::parse(bytes, index) else {
            continue;
        };
        // Prefer the typographic family (groups "Bold"/"Light" etc. under one
        // name) and fall back to the plain family name.
        let mut family = None;
        let mut fallback = None;
        for name in face.names() {
            if !name.is_unicode() {
                continue;
            }
            if name.name_id == ttf_parser::name_id::TYPOGRAPHIC_FAMILY {
                family = name.to_string();
            } else if name.name_id == ttf_parser::name_id::FAMILY {
                fallback = name.to_string();
            }
        }
        let Some(name) = family.or(fallback) else {
            continue;
        };
        let entry = out.entry(name).or_insert_with(|| (BTreeSet::new(), false));
        entry.0.insert(face.weight().to_number());
        if face.is_italic() {
            entry.1 = true;
        }
    }
}

fn scan_font_dir(dir: &Path, out: &mut FamilyMap, depth: u8) {
    if depth == 0 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            scan_font_dir(&path, out, depth - 1);
            continue;
        }
        let is_font = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| matches!(e.to_lowercase().as_str(), "ttf" | "otf" | "ttc" | "otc"))
            .unwrap_or(false);
        if !is_font {
            continue;
        }
        if let Ok(bytes) = fs::read(&path) {
            collect_faces_in_file(&bytes, out);
        }
    }
}

fn to_sorted_meta(map: FamilyMap) -> Vec<FontFamilyMeta> {
    let mut list: Vec<FontFamilyMeta> = map
        .into_iter()
        .map(|(family, (weights, has_italic))| FontFamilyMeta {
            family,
            weights: weights.into_iter().collect(),
            has_italic,
        })
        .collect();
    list.sort_by(|a, b| a.family.cmp(&b.family));
    list
}

/// Lists font families installed on this Mac (System, Library and the
/// user's own Library/Fonts), each with its real weights and italic
/// availability, for the font inspector's search. Empty on platforms this
/// hasn't been ported to yet.
#[tauri::command]
pub fn list_system_fonts(app: AppHandle) -> Result<Vec<FontFamilyMeta>, String> {
    list_system_fonts_impl(&app)
}

#[cfg(target_os = "macos")]
fn list_system_fonts_impl(app: &AppHandle) -> Result<Vec<FontFamilyMeta>, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    let dirs: [PathBuf; 3] = [
        PathBuf::from("/System/Library/Fonts"),
        PathBuf::from("/Library/Fonts"),
        home.join("Library/Fonts"),
    ];
    let mut map = FamilyMap::new();
    for dir in &dirs {
        scan_font_dir(dir, &mut map, 2);
    }
    Ok(to_sorted_meta(map))
}

/// Windows keeps its per-machine fonts in `C:\Windows\Fonts` and, since
/// Windows 10, lets a user install fonts just for themselves under
/// `%LOCALAPPDATA%\Microsoft\Windows\Fonts` — scanned the same way as the
/// macOS directories above (`scan_font_dir`/`collect_faces_in_file` read the
/// font files directly, so nothing about them is mac-specific).
#[cfg(target_os = "windows")]
fn list_system_fonts_impl(_app: &AppHandle) -> Result<Vec<FontFamilyMeta>, String> {
    let mut dirs: Vec<PathBuf> = vec![PathBuf::from(r"C:\Windows\Fonts")];
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        dirs.push(PathBuf::from(local_app_data).join(r"Microsoft\Windows\Fonts"));
    }
    let mut map = FamilyMap::new();
    for dir in &dirs {
        scan_font_dir(dir, &mut map, 2);
    }
    Ok(to_sorted_meta(map))
}

/// Linux has no single canonical font directory — `/usr/share/fonts` and
/// `/usr/local/share/fonts` cover a system-wide install, `~/.local/share/
/// fonts` is the modern (freedesktop.org) per-user location, and `~/.fonts`
/// is the older per-user one some tools still use — scanned the same
/// byte-level way as every other platform (`scan_font_dir`/
/// `collect_faces_in_file` read the font files directly; nothing about them
/// is OS-specific), just a different list of directories.
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn list_system_fonts_impl(app: &AppHandle) -> Result<Vec<FontFamilyMeta>, String> {
    let mut dirs: Vec<PathBuf> = vec![PathBuf::from("/usr/share/fonts"), PathBuf::from("/usr/local/share/fonts")];
    if let Ok(home) = app.path().home_dir() {
        dirs.push(home.join(".local/share/fonts"));
        dirs.push(home.join(".fonts"));
    }
    let mut map = FamilyMap::new();
    for dir in &dirs {
        scan_font_dir(dir, &mut map, 3); // deeper than macOS/Windows: distro font packages commonly nest a family under its own subdirectory
    }
    Ok(to_sorted_meta(map))
}

#[derive(Serialize, Deserialize)]
struct GoogleFontsCache {
    #[serde(rename = "fetchedAtMs")]
    fetched_at_ms: u64,
    families: Vec<FontFamilyMeta>,
}

const GOOGLE_FONTS_CACHE_TTL_MS: u64 = 24 * 60 * 60 * 1000;

fn google_fonts_cache_path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_cache_dir().ok()?;
    Some(dir.join("google-fonts-cache.json"))
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// A same-day repeat launch shouldn't pay for the network round-trip again —
/// the catalog barely changes day to day, so a cached copy under the TTL is
/// close enough and lets the font inspector come up instantly.
fn read_google_fonts_cache(app: &AppHandle) -> Option<Vec<FontFamilyMeta>> {
    let path = google_fonts_cache_path(app)?;
    let raw = fs::read_to_string(&path).ok()?;
    let cache: GoogleFontsCache = serde_json::from_str(&raw).ok()?;
    if now_ms().saturating_sub(cache.fetched_at_ms) > GOOGLE_FONTS_CACHE_TTL_MS {
        return None;
    }
    Some(cache.families)
}

fn write_google_fonts_cache(app: &AppHandle, families: &[FontFamilyMeta]) {
    let Some(path) = google_fonts_cache_path(app) else { return };
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let cache = GoogleFontsCache { fetched_at_ms: now_ms(), families: families.to_vec() };
    if let Ok(json) = serde_json::to_string(&cache) {
        let _ = fs::write(&path, json);
    }
}

/// Fetches the Google Fonts catalog, most popular first, each family with
/// its real weights and italic availability — the metadata endpoint's
/// `fonts` object keys are things like `"400"`, `"400i"`, `"700"`; a
/// one-weight display font like Pacifico only has `"400"`, while a
/// variable font like Inter has the full 100-900 (+ italics) range. Shells
/// out to `curl` rather than adding an HTTP client dependency; empty (not
/// an error) if there's no internet, and also if `curl` itself is missing —
/// true already-platform-gated behavior isn't needed here, since `curl` has
/// shipped in `System32` on Windows since the 1803 update, so this one
/// already works unmodified on Windows (only genuinely missing on an old
/// Windows install or a stripped-down Linux one). Cached to disk for a day — the 2.7MB
/// metadata response took 2+ seconds over the network, long enough to feel
/// like opening the board itself was slow (`useFontCatalog` only fetches
/// once a font is actually involved now, but the per-launch network cost on
/// top of that was still worth cutting).
#[tauri::command]
pub fn list_google_fonts(app: AppHandle) -> Result<Vec<FontFamilyMeta>, String> {
    if let Some(cached) = read_google_fonts_cache(&app) {
        return Ok(cached);
    }

    let output = crate::process::quiet_command("curl")
        .args(["-s", "--max-time", "8", "https://fonts.google.com/metadata/fonts"])
        .output();
    let Ok(output) = output else {
        return Ok(Vec::new()); // curl missing or couldn't run: no Google Fonts search, not fatal
    };
    if !output.status.success() {
        return Ok(Vec::new());
    }
    let Ok(value) = serde_json::from_slice::<serde_json::Value>(&output.stdout) else {
        return Ok(Vec::new());
    };
    let Some(list) = value.get("familyMetadataList").and_then(|v| v.as_array()) else {
        return Ok(Vec::new());
    };

    let mut families: Vec<(FontFamilyMeta, i64)> = list
        .iter()
        .filter_map(|entry| {
            let family = entry.get("family")?.as_str()?.to_string();
            let popularity = entry.get("popularity").and_then(|v| v.as_i64()).unwrap_or(i64::MAX);
            let mut weights = BTreeSet::new();
            let mut has_italic = false;
            if let Some(obj) = entry.get("fonts").and_then(|v| v.as_object()) {
                for key in obj.keys() {
                    let (digits, italic) = match key.strip_suffix('i') {
                        Some(rest) => (rest, true),
                        None => (key.as_str(), false),
                    };
                    if let Ok(w) = digits.parse::<u16>() {
                        weights.insert(w);
                        if italic {
                            has_italic = true;
                        }
                    }
                }
            }
            if weights.is_empty() {
                weights.insert(400); // unexpected shape from the endpoint: fall back to Regular rather than an empty list
            }
            Some((
                FontFamilyMeta { family, weights: weights.into_iter().collect(), has_italic },
                popularity,
            ))
        })
        .collect();
    families.sort_by_key(|(_, popularity)| *popularity);

    let metas: Vec<FontFamilyMeta> = families.into_iter().map(|(m, _)| m).collect();
    write_google_fonts_cache(&app, &metas);
    Ok(metas)
}
