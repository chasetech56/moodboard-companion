import type { ChangeEntry, Item } from "../types";

// Same relative-time shape as VersionHistory.tsx's own (private, unexported)
// helper and Home.tsx's two — a fourth near-duplicate rather than a new
// shared util, consistent with how this project has left that small bit of
// repetition alone each time before.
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
 * A read-only window onto `board.history` (lib/history.ts, tasks 49/51/54) —
 * the one piece of that groundwork with no UI surface until now. Board-level
 * info, not per-item, so it's shown only in the Inspector's no-selection
 * view, alongside Board name/Export board/Save as/Version history — the same
 * scoping those get, rather than repeated across every selection branch the
 * way the Layers panel deliberately is.
 *
 * Each entry's `summary`/`author` were computed and stored once, at the
 * moment the change happened (store.ts's dispatch wrapper) — this renders
 * them verbatim rather than recomputing anything live, since a later item
 * rename/delete shouldn't retroactively reword what already happened.
 *
 * A row is clickable when at least one of its `itemIds` still exists on the
 * board — clicking jumps to (selects + zooms to) whichever of them do.
 * A board-level entry (rename, sample-text, reorder, restore) always has an
 * empty `itemIds` (store.ts's `changeFor`) and a "remove" entry's ids are, by
 * definition, gone — both fall through to the same plain, non-interactive
 * row with no special-casing by `kind` needed.
 */
export function ActivityPanel({ history, items, onJump }: { history: ChangeEntry[] | undefined; items: Item[]; onJump: (ids: string[]) => void }) {
  const entries = history ? [...history].reverse() : [];
  return (
    <div className="field">
      <span className="label">Recent activity</span>
      <ul className="activity-list">
        {entries.length === 0 && <li className="muted">No changes yet.</li>}
        {entries.map((e) => {
          const liveIds = e.itemIds.filter((id) => items.some((it) => it.id === id));
          const meta = (
            <span className="muted activity-meta">
              {relativeTime(e.at)} · {e.author}
            </span>
          );
          return (
            <li key={e.id} className="activity-row">
              {liveIds.length > 0 ? (
                <button type="button" className="activity-row-btn" title="Select and zoom to this change's item(s)" onClick={() => onJump(liveIds)}>
                  <span className="activity-summary">{e.summary}</span>
                  {meta}
                </button>
              ) : (
                <>
                  <span className="activity-summary">{e.summary}</span>
                  {meta}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
