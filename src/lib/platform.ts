/** No Tauri OS-detection plugin is a dependency here, so a plain UA sniff is all this needs. */
const userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "";
export const isMac = userAgent.includes("Mac");
const isWindows = userAgent.includes("Windows");

/**
 * Shortcuts are written once, in Mac symbols, everywhere in this app; this
 * turns one into what the current platform's keyboard says: "⌘⇧Z" stays as it
 * is on a Mac and becomes "Ctrl+Shift+Z" elsewhere. Also works on a sentence
 * that contains shortcuts. (The key handlers already accept either ⌘ or Ctrl.)
 */
export function keys(text: string, mac: boolean = isMac): string {
  if (mac) return text;
  return text
    .replace(/[⌘⌃](?= )/g, "Ctrl")
    .replace(/[⌘⌃]/g, "Ctrl+")
    .replace(/⌥/g, "Alt+")
    .replace(/⇧/g, "Shift+");
}

/** "this Mac" / "this computer". */
export const THIS_COMPUTER = isMac ? "this Mac" : "this computer";

/** Label for buttons that open a folder in the system's file manager. */
export const REVEAL_LABEL = isMac ? "Reveal in Finder" : isWindows ? "Show in File Explorer" : "Show in file manager";

/** How to take a screenshot the Shelf will notice — a file on the Desktop on
 *  a Mac, the clipboard on Windows (shelf.rs doesn't watch screenshot files there). */
export const SCREENSHOT_HINT = isMac ? "⌘⇧4, saved to the Desktop" : isWindows ? "Win+Shift+S" : "with your system's screenshot tool";
