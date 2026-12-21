// Exporting a board (PNG/PDF) or a palette (ASE/CSS/JSON) to a file the
// user picks. On macOS, the save dialog and the PNG->PDF conversion both
// shell out to tools already on every Mac (osascript, sips) rather than
// adding a dialog plugin or a PDF-writing crate — same pattern as `curl` in
// fonts.rs. Windows has no equivalent single built-in CLI tool for either,
// so its fallbacks below take a different shape per function (see each).

use base64::Engine;
use std::fs;
use std::path::PathBuf;

fn applescript_quote(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

/// Shows a native "Save As" dialog and returns the chosen path, or `None` if
/// the user cancelled. `default_name` should include the extension (e.g.
/// "My Board.png") — neither platform's dialog below enforces a file-type
/// filter from it, so the extension itself is what sticks.
#[tauri::command]
pub fn choose_save_path(title: String, default_name: String) -> Result<Option<String>, String> {
    choose_save_path_impl(&title, &default_name)
}

#[cfg(target_os = "macos")]
fn choose_save_path_impl(title: &str, default_name: &str) -> Result<Option<String>, String> {
    let script = format!(
        "POSIX path of (choose file name with prompt \"{}\" default name \"{}\" default location (path to desktop))",
        applescript_quote(title),
        applescript_quote(default_name),
    );
    let output = std::process::Command::new("osascript")
        .arg("-e")
        .arg(&script)
        .output()
        .map_err(|e| e.to_string())?;

    if output.status.success() {
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        return Ok(Some(path));
    }

    let stderr = String::from_utf8_lossy(&output.stderr);
    if stderr.contains("-128") || stderr.contains("User canceled") {
        Ok(None) // the user closed/cancelled the dialog, not an error
    } else {
        Err(stderr.trim().to_string())
    }
}

/// Windows has no `osascript` equivalent, but every Windows install has
/// PowerShell, and PowerShell can show a real native Win32 save dialog by
/// loading the `System.Windows.Forms` assembly that ships with .NET — same
/// "shell out to something already there" choice as the macOS path, just a
/// different tool. Prints the chosen path to stdout on OK, nothing on
/// Cancel (there's no separate "user cancelled" error code to check here,
/// unlike AppleScript's -128).
#[cfg(target_os = "windows")]
fn choose_save_path_impl(title: &str, default_name: &str) -> Result<Option<String>, String> {
    fn ps_quote(s: &str) -> String {
        s.replace('\'', "''")
    }
    let script = format!(
        "Add-Type -AssemblyName System.Windows.Forms | Out-Null; \
         $f = New-Object System.Windows.Forms.SaveFileDialog; \
         $f.Title = '{title}'; \
         $f.FileName = '{name}'; \
         $f.InitialDirectory = [Environment]::GetFolderPath('Desktop'); \
         $f.OverwritePrompt = $true; \
         if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $f.FileName }}",
        title = ps_quote(title),
        name = ps_quote(default_name),
    );
    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
    Ok(if path.is_empty() { None } else { Some(path) })
}

/// Linux has no one dialog tool every distro ships (unlike macOS's
/// `osascript` or Windows' PowerShell) — `zenity` (GTK, the GNOME/most-distros
/// default) is tried first, falling back to `kdialog` (KDE) if zenity isn't
/// on PATH, same "shell out to whatever's already there" choice as the other
/// two platforms, just with two candidates instead of one. Neither ships a
/// distinct "user cancelled" signal beyond a non-zero exit code with empty
/// output, which is enough to tell apart from a real failure (empty stdout
/// *and* a non-zero exit — a real error from either tool always prints
/// something to stderr).
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn run_linux_dialog(mut zenity: std::process::Command, mut kdialog: std::process::Command) -> Result<Option<String>, String> {
    let try_run = |cmd: &mut std::process::Command| -> Option<Result<Option<String>, String>> {
        let output = cmd.output().ok()?; // binary not found / couldn't spawn: try the next one
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if output.status.success() && !path.is_empty() {
            return Some(Ok(Some(path)));
        }
        if !output.status.success() && path.is_empty() && String::from_utf8_lossy(&output.stderr).trim().is_empty() {
            return Some(Ok(None)); // cancelled: no output on either stream
        }
        Some(Err(String::from_utf8_lossy(&output.stderr).trim().to_string()))
    };
    if let Some(result) = try_run(&mut zenity) {
        return result;
    }
    if let Some(result) = try_run(&mut kdialog) {
        return result;
    }
    Err("No file dialog tool found — install zenity or kdialog".into())
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn choose_save_path_impl(title: &str, default_name: &str) -> Result<Option<String>, String> {
    let desktop = dirs_desktop_fallback();
    let suggested = desktop.join(default_name);
    let mut zenity = std::process::Command::new("zenity");
    zenity.args(["--file-selection", "--save", "--confirm-overwrite", "--title", title, "--filename"]).arg(&suggested);
    let mut kdialog = std::process::Command::new("kdialog");
    kdialog.args(["--getsavefilename"]).arg(&suggested).args(["--title", title]);
    run_linux_dialog(zenity, kdialog)
}

/// Neither `zenity` nor `kdialog` need `$HOME` resolved specially the way the
/// macOS/Windows paths do (`path to desktop` / `GetFolderPath('Desktop')`) —
/// there's no portable Rust stdlib way to ask for "the desktop folder" at
/// all, so this just suggests `$HOME` itself, which both dialogs happily
/// open to and let the user navigate from.
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn dirs_desktop_fallback() -> PathBuf {
    std::env::var("HOME").map(PathBuf::from).unwrap_or_else(|_| PathBuf::from("/"))
}

/// Shows a native folder-picker dialog and returns the chosen folder, or
/// `None` if cancelled — used by the Shelf's "watch a custom folder" setting
/// (shelf.rs). Same "shell out to what's already there" choice as
/// `choose_save_path` just above, one dialog verb earlier (`choose folder`
/// instead of `choose file name`).
#[tauri::command]
pub fn choose_folder(title: String) -> Result<Option<String>, String> {
    choose_folder_impl(&title)
}

#[cfg(target_os = "macos")]
fn choose_folder_impl(title: &str) -> Result<Option<String>, String> {
    let script = format!(
        "POSIX path of (choose folder with prompt \"{}\")",
        applescript_quote(title),
    );
    let output = std::process::Command::new("osascript")
        .arg("-e")
        .arg(&script)
        .output()
        .map_err(|e| e.to_string())?;
    if output.status.success() {
        return Ok(Some(String::from_utf8_lossy(&output.stdout).trim().to_string()));
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    if stderr.contains("-128") || stderr.contains("User canceled") {
        Ok(None)
    } else {
        Err(stderr.trim().to_string())
    }
}

#[cfg(target_os = "windows")]
fn choose_folder_impl(title: &str) -> Result<Option<String>, String> {
    fn ps_quote(s: &str) -> String {
        s.replace('\'', "''")
    }
    let script = format!(
        "Add-Type -AssemblyName System.Windows.Forms | Out-Null; \
         $f = New-Object System.Windows.Forms.FolderBrowserDialog; \
         $f.Description = '{title}'; \
         if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $f.SelectedPath }}",
        title = ps_quote(title),
    );
    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
    Ok(if path.is_empty() { None } else { Some(path) })
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn choose_folder_impl(title: &str) -> Result<Option<String>, String> {
    let home = dirs_desktop_fallback();
    let mut zenity = std::process::Command::new("zenity");
    zenity.args(["--file-selection", "--directory", "--title", title, "--filename"]).arg(&home);
    let mut kdialog = std::process::Command::new("kdialog");
    kdialog.args(["--getexistingdirectory"]).arg(&home).args(["--title", title]);
    run_linux_dialog(zenity, kdialog)
}

/// Shows a native "Open" file-picker dialog restricted to one extension
/// (e.g. "zip" for "Import board package…", package.rs) and returns the
/// chosen path, or `None` if cancelled — the third dialog verb alongside
/// `choose_save_path`/`choose_folder` above, same "shell out to what's
/// already there" choice.
#[tauri::command]
pub fn choose_open_file(title: String, extension: String) -> Result<Option<String>, String> {
    choose_open_file_impl(&title, &extension)
}

#[cfg(target_os = "macos")]
fn choose_open_file_impl(title: &str, extension: &str) -> Result<Option<String>, String> {
    let script = format!(
        "POSIX path of (choose file with prompt \"{}\" of type {{\"{}\"}})",
        applescript_quote(title),
        applescript_quote(extension),
    );
    let output = std::process::Command::new("osascript")
        .arg("-e")
        .arg(&script)
        .output()
        .map_err(|e| e.to_string())?;
    if output.status.success() {
        return Ok(Some(String::from_utf8_lossy(&output.stdout).trim().to_string()));
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    if stderr.contains("-128") || stderr.contains("User canceled") {
        Ok(None)
    } else {
        Err(stderr.trim().to_string())
    }
}

#[cfg(target_os = "windows")]
fn choose_open_file_impl(title: &str, extension: &str) -> Result<Option<String>, String> {
    fn ps_quote(s: &str) -> String {
        s.replace('\'', "''")
    }
    let script = format!(
        "Add-Type -AssemblyName System.Windows.Forms | Out-Null; \
         $f = New-Object System.Windows.Forms.OpenFileDialog; \
         $f.Title = '{title}'; \
         $f.Filter = 'Moodboard package (*.{ext})|*.{ext}'; \
         if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $f.FileName }}",
        title = ps_quote(title),
        ext = ps_quote(extension),
    );
    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
    Ok(if path.is_empty() { None } else { Some(path) })
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn choose_open_file_impl(title: &str, extension: &str) -> Result<Option<String>, String> {
    let home = dirs_desktop_fallback();
    let mut zenity = std::process::Command::new("zenity");
    zenity
        .args(["--file-selection", "--title", title, "--file-filter", &format!("*.{extension}"), "--filename"])
        .arg(&home);
    let mut kdialog = std::process::Command::new("kdialog");
    kdialog.args(["--getopenfilename"]).arg(&home).arg(format!("*.{extension}")).args(["--title", title]);
    run_linux_dialog(zenity, kdialog)
}

/// Writes base64-encoded bytes (binary or text — the frontend always
/// base64-encodes) straight to a path the user already chose.
#[tauri::command]
pub fn write_export_file(path: String, base64_data: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_data.as_bytes())
        .map_err(|e| e.to_string())?;
    fs::write(&path, bytes).map_err(|e| e.to_string())
}

/// Writes a PNG (given as base64) to `path` as a single-page PDF.
#[tauri::command]
pub fn write_png_as_pdf(path: String, png_base64: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(png_base64.as_bytes())
        .map_err(|e| e.to_string())?;
    write_png_as_pdf_impl(&path, &bytes)
}

/// Via `sips -s format pdf` — no PDF-writing crate needed.
#[cfg(target_os = "macos")]
fn write_png_as_pdf_impl(path: &str, bytes: &[u8]) -> Result<(), String> {
    let temp_dir = std::env::temp_dir();
    let temp_png: PathBuf = temp_dir.join(format!("moodboard-export-{}.png", std::process::id()));
    fs::write(&temp_png, bytes).map_err(|e| e.to_string())?;

    let result = std::process::Command::new("sips")
        .args(["-s", "format", "pdf", temp_png.to_str().ok_or("invalid temp path")?, "--out", path])
        .output();

    let _ = fs::remove_file(&temp_png); // best effort; a leftover temp file isn't worth failing the export over

    let output = result.map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    Ok(())
}

/// Windows (and, as a free side effect, Linux) have no single built-in CLI
/// tool like `sips` to shell out to, so this path does the two steps itself
/// instead: decode the PNG to raw pixels (the `png` crate — pure Rust, no
/// system library, used only for this), then hand-write a minimal
/// single-page PDF that embeds those pixels directly — same "write the
/// binary format by hand rather than pull in a big dependency" choice as
/// `src/lib/ase.ts`'s Adobe Swatch Exchange writer. See
/// `pdf::build_single_image_pdf` for why the image stream needs no
/// compression library either.
#[cfg(not(target_os = "macos"))]
fn write_png_as_pdf_impl(path: &str, bytes: &[u8]) -> Result<(), String> {
    let (width, height, rgb) = pdf::decode_png_to_rgb8(bytes)?;
    let zlib = pdf::zlib_store_uncompressed(&rgb);
    let pdf_bytes = pdf::build_single_image_pdf(width, height, &zlib);
    fs::write(path, pdf_bytes).map_err(|e| e.to_string())
}

/// A from-scratch PNG decoder and PDF writer, used only on platforms with no
/// `sips`-equivalent on hand (see `write_png_as_pdf_impl` above). Kept in
/// its own module since none of it is specific to *exporting a board* the
/// way the rest of this file is — it's just "turn RGB pixels into a PDF."
/// Verified once on macOS with the cfg gate temporarily lifted: a
/// hand-built 4-quadrant color test image round-tripped through
/// `decode_png_to_rgb8` → `zlib_store_uncompressed` →
/// `build_single_image_pdf`, and the result opened correctly in macOS's own
/// PDFKit (via `qlmanage -t`), with all four colors in the right quadrants —
/// real confirmation of the PNG decode and the handwritten zlib/PDF framing,
/// not just a read-through, even though the actual Windows code path
/// couldn't be run here.
#[cfg(not(target_os = "macos"))]
mod pdf {
    /// Decodes a PNG into `(width, height, interleaved RGB8 bytes)`. Any
    /// alpha channel is dropped (not composited against anything) — the
    /// board/palette PNGs this is ever called with are fully opaque
    /// renders, so there's nothing visible to lose.
    pub fn decode_png_to_rgb8(bytes: &[u8]) -> Result<(u32, u32, Vec<u8>), String> {
        let decoder = png::Decoder::new(bytes);
        let mut reader = decoder.read_info().map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; reader.output_buffer_size()];
        let info = reader.next_frame(&mut buf).map_err(|e| e.to_string())?;
        if info.bit_depth != png::BitDepth::Eight {
            return Err("Only 8-bit PNGs are supported for PDF export on this platform".into());
        }
        let pixels = &buf[..info.buffer_size()];
        let rgb = match info.color_type {
            png::ColorType::Rgb => pixels.to_vec(),
            png::ColorType::Rgba => pixels.chunks_exact(4).flat_map(|p| [p[0], p[1], p[2]]).collect(),
            png::ColorType::Grayscale => pixels.iter().flat_map(|&g| [g, g, g]).collect(),
            png::ColorType::GrayscaleAlpha => pixels.chunks_exact(2).flat_map(|p| [p[0], p[0], p[0]]).collect(),
            png::ColorType::Indexed => return Err("Indexed-color PNGs aren't supported for PDF export on this platform".into()),
        };
        Ok((info.width, info.height, rgb))
    }

    /// Wraps already-raw bytes in the minimal zlib container PDF's
    /// `/FlateDecode` filter expects (a 2-byte header, one or more DEFLATE
    /// blocks, a trailing Adler-32 checksum) using DEFLATE's "stored"
    /// (uncompressed) block type — valid, standard-conforming zlib data
    /// that any PDF reader can inflate, just with no compression applied.
    /// Trades file size (no smaller than the raw pixel data) for not
    /// needing a compression crate at all — a deliberate trade given this
    /// path only runs as a fallback, not the primary (macOS/`sips`) one.
    pub fn zlib_store_uncompressed(data: &[u8]) -> Vec<u8> {
        let mut out = Vec::with_capacity(data.len() + data.len() / 65535 * 5 + 11);
        out.extend_from_slice(&[0x78, 0x01]); // CMF/FLG: deflate, 32K window, no preset dictionary
        let mut i = 0;
        loop {
            let remaining = data.len() - i;
            let chunk_len = remaining.min(65535);
            let is_final = i + chunk_len >= data.len();
            out.push(if is_final { 1 } else { 0 }); // BFINAL + BTYPE=00 (stored), byte-aligned
            out.extend_from_slice(&(chunk_len as u16).to_le_bytes());
            out.extend_from_slice(&(!(chunk_len as u16)).to_le_bytes());
            out.extend_from_slice(&data[i..i + chunk_len]);
            i += chunk_len;
            if is_final {
                break;
            }
        }
        out.extend_from_slice(&adler32(data).to_be_bytes());
        out
    }

    fn adler32(data: &[u8]) -> u32 {
        const MOD_ADLER: u32 = 65521;
        let (mut a, mut b) = (1u32, 0u32);
        for &byte in data {
            a = (a + byte as u32) % MOD_ADLER;
            b = (b + a) % MOD_ADLER;
        }
        (b << 16) | a
    }

    /// A minimal, spec-valid single-page PDF: a Catalog/Pages/Page object
    /// tree, a content stream that places one image XObject across the
    /// whole page, and the image itself as a `/DeviceRGB` `/FlateDecode`
    /// stream. Handwritten (not via a PDF crate) the same way
    /// `src/lib/ase.ts` hand-writes the ASE binary format — this is a small,
    /// fixed shape, not a general PDF writer.
    pub fn build_single_image_pdf(width: u32, height: u32, rgb_deflate: &[u8]) -> Vec<u8> {
        let mut buf: Vec<u8> = Vec::new();
        let mut offsets: Vec<usize> = Vec::new();

        buf.extend_from_slice(b"%PDF-1.4\n");

        offsets.push(buf.len());
        buf.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

        offsets.push(buf.len());
        buf.extend_from_slice(b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

        offsets.push(buf.len());
        buf.extend_from_slice(
            format!(
                "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {width} {height}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n"
            )
            .as_bytes(),
        );

        let content = format!("q {width} 0 0 {height} 0 0 cm /Im0 Do Q");
        offsets.push(buf.len());
        buf.extend_from_slice(format!("4 0 obj\n<< /Length {} >>\nstream\n", content.len()).as_bytes());
        buf.extend_from_slice(content.as_bytes());
        buf.extend_from_slice(b"\nendstream\nendobj\n");

        offsets.push(buf.len());
        buf.extend_from_slice(
            format!(
                "5 0 obj\n<< /Type /XObject /Subtype /Image /Width {width} /Height {height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length {} >>\nstream\n",
                rgb_deflate.len()
            )
            .as_bytes(),
        );
        buf.extend_from_slice(rgb_deflate);
        buf.extend_from_slice(b"\nendstream\nendobj\n");

        let xref_offset = buf.len();
        buf.extend_from_slice(format!("xref\n0 {}\n", offsets.len() + 1).as_bytes());
        buf.extend_from_slice(b"0000000000 65535 f \n");
        for off in &offsets {
            buf.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
        }
        buf.extend_from_slice(
            format!("trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF", offsets.len() + 1).as_bytes(),
        );

        buf
    }
}
