import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

type Props = {
  title: string;
  message?: string;
  label: string;
  defaultValue: string;
  confirmLabel: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
};

/**
 * A real name-entry dialog — same overlay/card shape as `ConfirmDialog`
 * (reuses its `.confirm-*` CSS), just with a text field instead of a yes/no
 * choice. Built for "Save As" (task: renaming a board copy before it's
 * written, instead of always auto-naming it "<name> copy"), but generic
 * enough for any other "ask for one short piece of text" case. The input is
 * focused and pre-selected on open so retyping the whole name is one
 * keystroke away; Enter submits, Escape cancels, same as `ConfirmDialog`.
 */
export function PromptDialog({ title, message, label, defaultValue, confirmLabel, onConfirm, onCancel }: Props) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (trimmed) onConfirm(trimmed);
  };

  return (
    <div
      className="confirm-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onKeyDown={onKeyDown}
    >
      <form className="confirm-dialog" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit}>
        <h2 className="confirm-title">{title}</h2>
        {message && <p className="confirm-message">{message}</p>}
        <label className="field">
          <span className="label">{label}</span>
          <input ref={inputRef} value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <div className="confirm-actions">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!value.trim()}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
