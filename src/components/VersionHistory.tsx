import { useEffect, useState, type Dispatch, type KeyboardEvent } from "react";
import { History, Trash2 } from "lucide-react";
import type { Action } from "../store";
import { deleteSnapshot, listSnapshots, loadSnapshot, saveSnapshot, type SnapshotSummary } from "../lib/snapshots";
import { newId } from "../lib/id";
import { keys } from "../lib/platform";
import { PromptDialog } from "./PromptDialog";
import { ConfirmDialog } from "./ConfirmDialog";

type Props = {
  folder: string;
  /** Flushed before saving a snapshot, same reasoning as task 50's package
   *  export — a snapshot should reflect the latest edits, not a stale
   *  on-disk copy from mid-debounce. */
  flushSave: () => Promise<void>;
  dispatch: Dispatch<Action>;
  onClose: () => void;
};

function relativeTime(ms: number): string {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/**
 * Named version snapshots (task 52) — manual, user-labeled checkpoints of a
 * board's content, separate from both the in-memory undo stack (resets every
 * time the board is reopened) and autosave (continuous, never asks). Same
 * "backdrop + centered card" overlay shape as CommandPalette/TemplatePicker/
 * TagFilter; `PromptDialog`/`ConfirmDialog` render as siblings of that
 * overlay (not nested inside it) specifically so an Escape press inside one
 * of them doesn't also bubble through this component's own Escape handler —
 * the same race task 36 found and fixed for ConfirmDialog vs. a screen's
 * global shortcuts, just one level up.
 */
export function VersionHistory({ folder, flushSave, dispatch, onClose }: Props) {
  const [snapshots, setSnapshots] = useState<SnapshotSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<SnapshotSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SnapshotSummary | null>(null);

  const refresh = () => {
    listSnapshots(folder)
      .then(setSnapshots)
      .catch(() => setError("Couldn't read this board's version history."));
  };

  useEffect(refresh, [folder]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const confirmSave = async (name: string) => {
    setSaving(false);
    try {
      await flushSave();
      await saveSnapshot(folder, newId(), name);
      refresh();
    } catch {
      setError("Couldn't save a snapshot.");
    }
  };

  const confirmRestore = async () => {
    const target = restoreTarget;
    if (!target) return;
    setRestoreTarget(null);
    try {
      const snapshot = await loadSnapshot(folder, target.id);
      if (!snapshot) {
        setError("That version is gone — it may have already been deleted.");
        refresh();
        return;
      }
      dispatch({ type: "restoreSnapshot", items: snapshot.items, sampleText: snapshot.sampleText, view: snapshot.view, name: target.name });
      onClose();
    } catch {
      setError("Couldn't restore that version.");
    }
  };

  const confirmDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    setDeleteTarget(null);
    try {
      await deleteSnapshot(folder, target.id);
      refresh();
    } catch {
      setError("Couldn't delete that version.");
    }
  };

  return (
    <>
      <div className="confirm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={onKeyDown}>
        <div className="confirm-dialog version-history" role="dialog" aria-modal="true" aria-label="Version history">
          <h2 className="confirm-title">Version history</h2>
          <p className="confirm-message">
            Named checkpoints of this board — separate from undo (which resets when you reopen the board) and autosave (which never asks first).
          </p>
          <button className="btn" onClick={() => setSaving(true)}>
            <History size={14} />
            Save snapshot…
          </button>
          {error && <p className="version-error">{error}</p>}
          <ul className="version-list">
            {snapshots === null && <li className="muted">Loading…</li>}
            {snapshots?.length === 0 && <li className="muted">No snapshots yet.</li>}
            {snapshots?.map((s) => (
              <li key={s.id} className="version-row">
                <div className="version-row-info">
                  <span className="version-name">{s.name}</span>
                  <span className="muted">{relativeTime(s.at)}</span>
                </div>
                <div className="row">
                  <button className="btn" onClick={() => setRestoreTarget(s)}>
                    Restore
                  </button>
                  <button className="btn danger" title="Delete this snapshot" onClick={() => setDeleteTarget(s)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="confirm-actions">
            <button className="btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
      {saving && (
        <PromptDialog
          title="Save a snapshot"
          message="Names a checkpoint of this board's current content — restore it later even after many more edits."
          label="Name"
          defaultValue={new Date().toLocaleString()}
          confirmLabel="Save"
          onConfirm={confirmSave}
          onCancel={() => setSaving(false)}
        />
      )}
      {restoreTarget && (
        <ConfirmDialog
          title="Restore this version?"
          message={`Replaces the board's current content with "${restoreTarget.name}" (from ${relativeTime(restoreTarget.at)}). ${keys("You can undo this with ⌘Z right after.")}`}
          confirmLabel="Restore"
          onConfirm={confirmRestore}
          onCancel={() => setRestoreTarget(null)}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete this version?"
          message={`Permanently deletes "${deleteTarget.name}". This can't be undone.`}
          confirmLabel="Delete"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
