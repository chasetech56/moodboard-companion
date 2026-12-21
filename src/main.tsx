import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applySettings, loadSettings } from "./lib/settings";
import "./styles.css";

// Applied here, before React mounts anything, so there's no flash of the
// default theme/accent before useSettings' own effect would otherwise run.
applySettings(loadSettings());

// WKWebView's own right-click menu ("Reload", "Inspect Element") is a
// browser-debug affordance, not something this app ever meant to expose —
// there's no page to reload and no reason an end user would want devtools.
// Left alone in dev (`import.meta.env.DEV`) so Inspect Element is still
// reachable while working on the app itself; suppressed everywhere else in
// production. Only suppressed outside editable text, so the OS's own
// Cut/Copy/Paste context menu still works in a note's textarea, the board
// name field, etc. — this isn't a blanket "no right-click", just removing
// the one generic, purposeless default menu on the canvas and its chrome.
if (!import.meta.env.DEV) {
  document.addEventListener("contextmenu", (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    e.preventDefault();
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
