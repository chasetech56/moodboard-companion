import { useEffect, useRef } from "react";
import { Tag as TagIcon } from "lucide-react";
import type { TagCount } from "../lib/tags";

type Props = {
  tags: TagCount[];
  onPick: (tag: string) => void;
  onCancel: () => void;
};

/**
 * "Find by tag" (Eagle-style smart-folder idea, collapsed down to this app's
 * single-board scope): lists every tag used anywhere on the current board,
 * with how many items carry it. Picking one selects those items — reusing
 * the existing selection/Zoom-to-selection/Inspector multi-select machinery
 * rather than inventing a new "filtered view" concept of its own.
 */
export function TagFilter({ tags, onPick, onCancel }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);

  // Same "focus something inside on mount" trick ConfirmDialog/CropEditor
  // use, so Escape has something to bubble up from.
  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  return (
    <div
      className="confirm-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="confirm-dialog template-picker" role="dialog" aria-modal="true" aria-label="Find by tag">
        <h2 className="confirm-title">Find by tag</h2>
        {tags.length === 0 ? (
          <p className="confirm-message">No items are tagged yet — add a tag from an item's Inspector panel.</p>
        ) : (
          <div className="template-list">
            {tags.map(({ tag, count }) => (
              <button key={tag} className="template-option" onClick={() => onPick(tag)}>
                <span className="template-option-icon blank">
                  <TagIcon size={15} />
                </span>
                <span className="template-option-text">
                  <span className="template-option-name">{tag}</span>
                  <span className="template-option-desc">
                    {count} item{count === 1 ? "" : "s"}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="confirm-actions">
          <button ref={closeRef} className="btn" onClick={onCancel}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
