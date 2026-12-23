import { Plus, X } from "lucide-react";
import { keys } from "../lib/platform";

export type OpenTab = { folder: string; name: string };

type Props = {
  tabs: OpenTab[];
  activeFolder: string;
  onSelect: (folder: string) => void;
  onClose: (folder: string) => void;
  onHome: () => void;
};

/**
 * A strip of open boards (Board/Split mode only — see App.tsx), so switching
 * between a few boards you're actively working on doesn't mean closing one
 * to open another via Home. Tabs are purely a navigation list: closing one
 * never deletes the board, it just stops showing it here (same "close tab,
 * not the document" distinction every tabbed editor makes).
 */
export function TabBar({ tabs, activeFolder, onSelect, onClose, onHome }: Props) {
  return (
    <div className="tab-bar" role="tablist" aria-label="Open boards">
      {tabs.map((t) => {
        const active = t.folder === activeFolder;
        return (
          <div key={t.folder} className={`tab${active ? " active" : ""}`} role="tab" aria-selected={active}>
            <button className="tab-open" onClick={() => onSelect(t.folder)} title={t.name}>
              {t.name}
            </button>
            <button
              className="tab-close"
              aria-label={`Close "${t.name}"`}
              title={keys("Close tab (⌘W)")}
              onClick={(e) => {
                e.stopPropagation();
                onClose(t.folder);
              }}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
      <button className="tab-add" aria-label="All boards" title={keys("All boards (⌘0)")} onClick={onHome}>
        <Plus size={14} />
      </button>
    </div>
  );
}
