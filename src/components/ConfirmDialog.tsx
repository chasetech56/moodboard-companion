import { useEffect, useRef, type KeyboardEvent } from "react";

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * This app's first real modal: a small centered dialog for confirming an
 * action that can't be undone. Not built on window.confirm() — that isn't
 * reliably backed by an actual native dialog in Tauri's webview (confirmed
 * live: Home's board-card Delete button first shipped on window.confirm()
 * and silently did nothing, since the call resolved with no visible prompt
 * at all) — so this is a real DOM overlay instead, same "backdrop + centered
 * card" shape the command palette already uses. Cancel is focused by
 * default, not Confirm, so pressing Enter out of habit doesn't accidentally
 * confirm a destructive action.
 */
export function ConfirmDialog({ title, message, confirmLabel, danger, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      // Without this, a screen with its own global keydown shortcuts (e.g.
      // BoardScreen's) would still see this same Escape bubble all the way
      // to `window` — and since it fires *after* this handler has already
      // closed the dialog, a same-keypress guard there (checking "is this
      // dialog still open") loses the race and reads the already-cleared
      // state, so the underlying screen's own Escape behavior (clearing the
      // canvas selection, for one) would run too.
      e.stopPropagation();
      onCancel();
    }
  };

  return (
    <div
      className="confirm-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onKeyDown={onKeyDown}
    >
      <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h2 className="confirm-title">{title}</h2>
        <p className="confirm-message">{message}</p>
        <div className="confirm-actions">
          <button ref={cancelRef} className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className={`btn${danger ? " danger-filled" : " primary"}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
