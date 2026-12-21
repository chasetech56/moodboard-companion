import { useEffect, useRef, type KeyboardEvent } from "react";
import { LayoutTemplate } from "lucide-react";
import { BOARD_TEMPLATES } from "../lib/templates";

type Props = {
  onPick: (templateId: string | null) => void;
  onCancel: () => void;
};

/**
 * Offered from Home's "New board" flow (task 43): "Blank board" (the
 * pre-existing behavior, always first) plus a few starter templates. Same
 * "overlay + centered card" shape as ConfirmDialog/CommandPalette — picking
 * any option (including Blank) closes it and creates the board immediately,
 * there's no separate confirm step.
 */
export function TemplatePicker({ onPick, onCancel }: Props) {
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // see ConfirmDialog's own note on why this matters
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
      <div className="confirm-dialog template-picker" role="dialog" aria-modal="true" aria-label="New board">
        <h2 className="confirm-title">New board</h2>
        <div className="template-list">
          <button ref={firstRef} className="template-option" onClick={() => onPick(null)}>
            <span className="template-option-icon blank" aria-hidden>
              <LayoutTemplate size={18} />
            </span>
            <span className="template-option-text">
              <span className="template-option-name">Blank board</span>
              <span className="template-option-desc">Start from an empty canvas.</span>
            </span>
          </button>
          {BOARD_TEMPLATES.map((t) => (
            <button key={t.id} className="template-option" onClick={() => onPick(t.id)}>
              <span className="template-option-icon" aria-hidden>
                <LayoutTemplate size={18} />
              </span>
              <span className="template-option-text">
                <span className="template-option-name">{t.name}</span>
                <span className="template-option-desc">{t.description}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="confirm-actions">
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
