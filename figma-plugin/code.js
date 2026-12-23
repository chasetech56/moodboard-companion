// "Send to Moodboard" — a minimal Figma plugin (task 56). Exports the current
// selection (or the topmost frame on the page if nothing is selected) as a
// PNG and hands it to the UI iframe, which POSTs it to the desktop app's
// localhost receiver (src-tauri/src/plugin_server.rs, port 43872). The app
// drops it into the Shelf, same as a clipboard/screenshot capture.
//
// To load in Figma desktop: Plugins → Development → "Import plugin from
// manifest…", point it at this folder's manifest.json. Then run it with the
// Moodboard app open; the selection lands in the Shelf (tool-rail button, or
// press C).
//
// STILL TO VERIFY IN FIGMA (this was built as a spike; the localhost receiver
// side is confirmed, the Figma side is not):
//   1. Whether Figma's `networkAccess.allowedDomains` accepts
//      `http://127.0.0.1:43872` / `http://localhost:43872` (an IP and a
//      non-https URL). If Figma rejects these, the `fetch` in ui.html will
//      fail with a network error — that's the single thing that decides
//      whether this channel works at all.
//   2. Whether the plugin iframe's cross-origin `fetch` is permitted. The
//      body is `text/plain` (a "simple" content type, so no CORS preflight),
//      and the server answers every response with
//      `Access-Control-Allow-Origin: *`.
//   If the localhost path is blocked, the fallback is the clipboard → the
//   app's Shelf already watches the clipboard (Settings → Shelf → "Watch for
//   new images"); the plugin would instead copy the exported PNG to the
//   clipboard and the existing watcher picks it up with no server needed.

figma.showUI(__html__, { width: 280, height: 200 });

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function sendSelection() {
  const selection = figma.currentPage.selection;
  // Nothing selected → fall back to the topmost FRAME on the page, which is
  // almost always "the thing I'm looking at".
  const nodes = selection.length > 0
    ? selection
    : figma.currentPage.children.filter((n) => n.type === "FRAME").slice(0, 1);
  if (nodes.length === 0) {
    figma.ui.postMessage({ type: "error", message: "Select something first." });
    return;
  }
  try {
    const bytes = await nodes[0].exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 2 } });
    figma.ui.postMessage({ type: "image", base64: bytesToBase64(bytes), name: nodes[0].name });
  } catch (err) {
    figma.ui.postMessage({ type: "error", message: "Couldn't export the selection." });
  }
}

figma.ui.onmessage = (msg) => {
  if (msg && msg.type === "send") {
    void sendSelection();
  }
};
