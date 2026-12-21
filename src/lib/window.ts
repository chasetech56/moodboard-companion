import type { WindowMode } from "../types";

/** True inside the desktop app; false when running in a normal browser with `npm run dev`. */
export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** No Tauri OS-detection plugin is a dependency here, so a plain UA sniff is all this needs. */
const isMac = typeof navigator !== "undefined" && navigator.userAgent.includes("Mac");

const DOCK_WIDTH = 360;
const FLOAT_SIZE = { width: 320, height: 440 };

/**
 * Resize and position the app window for a mode. In a browser this does
 * nothing, so the UI can still be built and tested with `npm run dev`.
 */
export async function applyWindowMode(mode: WindowMode): Promise<void> {
  if (!isDesktop) return;
  const { getCurrentWindow, currentMonitor, LogicalSize, LogicalPosition } = await import(
    "@tauri-apps/api/window"
  );
  const win = getCurrentWindow();
  const monitor = await currentMonitor();
  const scale = monitor?.scaleFactor ?? 1;
  const screenW = monitor ? monitor.size.width / scale : 1440;
  const screenH = monitor ? monitor.size.height / scale : 900;
  const originX = monitor ? monitor.position.x / scale : 0;
  const originY = monitor ? monitor.position.y / scale : 0;
  // macOS reserves a global menu bar strip at the top of the screen; Windows
  // (and Linux) have no such thing — each app's own window chrome is all
  // there is, so there's nothing to leave room for there.
  const menuBar = isMac ? 28 : 0;

  // Only Float drops the native title bar: it's a small floating panel (see
  // its opacity slider in Dock.tsx), not a normal titled window, and a
  // standard title bar would both look oversized on it and paint an opaque
  // strip across the top no CSS trick can make see-through.
  await win.setDecorations(mode !== "float");

  switch (mode) {
    case "board":
      await win.setAlwaysOnTop(false);
      await win.setSize(new LogicalSize(Math.min(1280, screenW), Math.min(800, screenH - menuBar)));
      await win.center();
      break;
    case "split":
      await win.setAlwaysOnTop(false);
      await win.setSize(new LogicalSize(screenW / 2, screenH - menuBar));
      await win.setPosition(new LogicalPosition(originX + screenW / 2, originY + menuBar));
      break;
    case "dock":
      await win.setAlwaysOnTop(true);
      await win.setSize(new LogicalSize(DOCK_WIDTH, screenH - menuBar));
      await win.setPosition(new LogicalPosition(originX + screenW - DOCK_WIDTH, originY + menuBar));
      break;
    case "float":
      await win.setAlwaysOnTop(true);
      await win.setSize(new LogicalSize(FLOAT_SIZE.width, FLOAT_SIZE.height));
      await win.setPosition(
        new LogicalPosition(originX + screenW - FLOAT_SIZE.width - 24, originY + menuBar + 24),
      );
      break;
  }
}

export async function setAlwaysOnTop(on: boolean): Promise<void> {
  if (!isDesktop) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().setAlwaysOnTop(on);
}
