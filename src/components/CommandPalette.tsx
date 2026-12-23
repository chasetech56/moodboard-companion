import { useEffect, useMemo, useRef, useState } from "react";
import Fuse from "fuse.js";
import { Search } from "lucide-react";
import { keys } from "../lib/platform";

export type Command = {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
};

export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Fuzzy, not just substring — "cmd plt" now finds "Command palette", and a
  // typo or two still surfaces the right command. ignoreLocation: a match
  // shouldn't be penalized for sitting mid-label ("Export board as PNG").
  const fuse = useMemo(() => new Fuse(commands, { keys: ["label"], threshold: 0.4, ignoreLocation: true }), [commands]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return commands;
    return fuse.search(q).map((r) => r.item);
  }, [fuse, commands, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const run = (cmd: Command | undefined) => {
    if (!cmd) return;
    onClose();
    cmd.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(filtered[activeIndex]);
    }
  };

  return (
    <div className="command-palette-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="command-palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="command-palette-input">
          <Search size={16} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Type a command…"
            aria-label="Search commands"
            autoComplete="off"
          />
        </div>
        <div className="command-palette-list" ref={listRef} role="listbox">
          {filtered.length === 0 && <div className="command-palette-empty">No matching commands</div>}
          {filtered.map((cmd, i) => (
            <button
              key={cmd.id}
              type="button"
              data-index={i}
              role="option"
              aria-selected={i === activeIndex}
              className={`command-palette-item${i === activeIndex ? " active" : ""}`}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => run(cmd)}
            >
              <span>{cmd.label}</span>
              {cmd.hint && <kbd>{keys(cmd.hint)}</kbd>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
