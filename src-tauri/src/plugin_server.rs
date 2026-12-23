// Localhost receiver for the Figma plugin (task 56): a tiny HTTP listener on
// 127.0.0.1 that accepts a POST /upload carrying the plugin's exported
// selection and drops it into the Shelf (shelf.rs's `ingest_external_image`),
// so "Send selection to Moodboard" in Figma lands in the Shelf like any other
// capture.
//
// Hand-rolled `std::net` server (no HTTP crate) — same "write it by hand
// rather than pull in a dependency" choice as the ASE/PDF writers. The only
// client is our own plugin, so this implements exactly what that one request
// needs: a POST whose body is the PNG base64-encoded as `text/plain`. Using
// `text/plain` on purpose — it's one of the browser's "simple" content types,
// so the plugin iframe's cross-origin `fetch` does NOT send a CORS preflight;
// the response still carries `Access-Control-Allow-Origin: *` so the plugin
// can read the status.

use base64::Engine;
use std::io::{Read, Write};
use std::net::TcpListener;

/// Fixed, uncommon port. If two app instances run at once the second logs a
/// bind error and continues without the plugin receiver — the app itself is
/// unaffected.
pub const PLUGIN_PORT: u16 = 43872;

pub fn spawn_plugin_server(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let listener = match TcpListener::bind(("127.0.0.1", PLUGIN_PORT)) {
            Ok(l) => l,
            Err(e) => {
                eprintln!("plugin server: could not bind 127.0.0.1:{PLUGIN_PORT} — Figma plugin transfers disabled: {e}");
                return;
            }
        };
        for stream in listener.incoming() {
            let Ok(stream) = stream else { continue };
            let app = app.clone();
            std::thread::spawn(move || {
                if let Err(e) = handle_connection(stream, &app) {
                    eprintln!("plugin server: {e}");
                }
            });
        }
    });
}

fn find_subsequence(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

fn write_response(stream: &mut std::net::TcpStream, status: &str, body: &str) -> Result<(), String> {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Length: {}\r\nContent-Type: text/plain\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    stream.write_all(response.as_bytes()).map_err(|e| e.to_string())
}

fn handle_connection(mut stream: std::net::TcpStream, app: &tauri::AppHandle) -> Result<(), String> {
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(10)));

    // Read the request head (through the blank line that ends the headers).
    let mut buf = Vec::new();
    let mut tmp = [0u8; 1024];
    let header_end = loop {
        let n = stream.read(&mut tmp).map_err(|e| e.to_string())?;
        if n == 0 {
            return Ok(()); // client closed without a full request
        }
        buf.extend_from_slice(&tmp[..n]);
        if let Some(pos) = find_subsequence(&buf, b"\r\n\r\n") {
            break pos + 4;
        }
        if buf.len() > 64 * 1024 {
            return write_response(&mut stream, "431 Request Header Fields Too Large", "headers too large");
        }
    };

    let header_text = String::from_utf8_lossy(&buf[..header_end]).to_string();
    let first_line = header_text.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("");

    if method == "OPTIONS" {
        // Tauri/webview won't normally preflight a text/plain POST, but answer
        // it anyway so the endpoint is robust to a stricter client.
        return write_response(&mut stream, "204 No Content", "");
    }
    if method != "POST" || path != "/upload" {
        return write_response(&mut stream, "404 Not Found", "not found");
    }

    let content_length = header_text
        .lines()
        .find_map(|l| l.strip_prefix("content-length:").or_else(|| l.strip_prefix("Content-Length:")))
        .and_then(|v| v.trim().parse::<usize>().ok())
        .unwrap_or(0);
    if content_length == 0 || content_length > 64 * 1024 * 1024 {
        return write_response(&mut stream, "400 Bad Request", "missing or oversized body");
    }

    let mut body = Vec::with_capacity(content_length);
    let already = &buf[header_end..];
    body.extend_from_slice(already);
    let mut remaining = content_length.saturating_sub(already.len());
    let mut chunk = [0u8; 8192];
    while remaining > 0 {
        let take = remaining.min(chunk.len());
        let n = stream.read(&mut chunk[..take]).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        body.extend_from_slice(&chunk[..n]);
        remaining -= n;
    }
    if body.len() < content_length {
        return write_response(&mut stream, "400 Bad Request", "truncated body");
    }

    let text = String::from_utf8_lossy(&body);
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(text.trim().as_bytes())
        .map_err(|_| {
            // Decode failure isn't a server bug to report via the connection —
            // just tell the client its body wasn't valid base64.
            let _ = write_response(&mut stream, "400 Bad Request", "body is not valid base64");
            "invalid base64 body"
        })?;

    crate::shelf::ingest_external_image(app, &bytes, "figma")?;
    write_response(&mut stream, "200 OK", "ok")
}
