import { Home, Settings } from "lucide-react";
import type { SaveStatus } from "../store";
import type { WindowMode } from "../types";
import { keys } from "../lib/platform";

const MODES: { id: WindowMode; label: string; key: string }[] = [
  { id: "board", label: "Board", key: "⌘1" },
  { id: "split", label: "Split", key: "⌘2" },
  { id: "dock", label: "Dock", key: "⌘3" },
  { id: "float", label: "Float", key: "⌘4" },
];

const SAVE_STATUS_LABEL: Record<SaveStatus, string> = { saved: "Saved", saving: "Saving…", error: "Couldn't save" };

type Props = {
  boardName: string;
  mode: WindowMode;
  setMode: (m: WindowMode) => void;
  onTop: boolean;
  setOnTop: (v: boolean) => void;
  zoom: number;
  onHome?: () => void;
  showInspector: boolean;
  setShowInspector: (v: boolean) => void;
  saveStatus: SaveStatus;
  /** Reachable from every window mode, not just Home's own gear icon — a
   *  board being open shouldn't block getting to Settings. */
  onOpenSettings: () => void;
};

export function TopBar({
  boardName,
  mode,
  setMode,
  onTop,
  setOnTop,
  zoom,
  onHome,
  showInspector,
  setShowInspector,
  saveStatus,
  onOpenSettings,
}: Props) {
  const compact = mode === "dock" || mode === "float";
  return (
    <header className={`topbar${compact ? " compact" : ""}`} data-tauri-drag-region>
      {onHome && mode === "board" && (
        <>
          <button className="breadcrumb-link" onClick={onHome} title={keys("All boards (⌘0)")}>
            Boards
          </button>
          <span className="breadcrumb-sep">/</span>
        </>
      )}
      <span className="board-name" data-tauri-drag-region>{boardName}</span>

      {!compact && (
        <>
          <span className="zoom">{Math.round(zoom * 100)}%</span>
          <span className={`save-status save-status-${saveStatus}`} role="status">
            {SAVE_STATUS_LABEL[saveStatus]}
          </span>
        </>
      )}

      <div className="spacer" data-tauri-drag-region />

      <div className="segmented" role="group" aria-label="Window mode">
        {MODES.map((m) => (
          <button key={m.id} className={m.id === mode ? "on" : ""} onClick={() => setMode(m.id)} title={`${m.label} (${keys(m.key)})`}>
            {compact ? m.label[0] : m.label}
          </button>
        ))}
      </div>
      {mode === "board" && (
        <button
          className={`panel-toggle${showInspector ? "" : " on"}`}
          aria-pressed={!showInspector}
          onClick={() => setShowInspector(!showInspector)}
          title={`${showInspector ? "Hide" : "Show"} panel (${keys("⌘\\")})`}
        >
          Panel
        </button>
      )}
      <button className={`pin${onTop ? " on" : ""}`} aria-pressed={onTop} onClick={() => setOnTop(!onTop)} title="Always on top">
        On top
      </button>
      {/* Reachable from every window mode, not just Board's own breadcrumb
          above (which only renders there) — same "shouldn't be blocked by
          which mode you're in" reasoning task 36 already applied to the
          Settings button right next to it. */}
      {onHome && (
        <button className="home-icon-btn" onClick={onHome} title={keys("All boards (⌘0)")} aria-label="All boards">
          <Home size={14} aria-hidden="true" />
        </button>
      )}
      <button className="home-icon-btn" onClick={onOpenSettings} title="Settings" aria-label="Settings">
        <Settings size={14} aria-hidden="true" />
      </button>
    </header>
  );
}
