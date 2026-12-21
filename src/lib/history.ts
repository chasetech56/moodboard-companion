// A board's lightweight, capped change log (ChangeEntry, types.ts) — local
// groundwork for the eventual move to online collaboration, not a shipped
// collaborative feature on its own yet. Deliberately not a full replayable
// event stream: an "add" action's full item payload (an image's data URL,
// say) would make the log balloon to many times the board's own size, so
// this only ever records a short description of what happened, never the
// actual before/after item data. A future sync/merge layer still needs
// "what changed, when, by whom" to reason about ordering and attribution
// even under a state-based (not operation-based) merge strategy.

import type { ChangeEntry, Item } from "../types";
import { newId } from "./id";

// A board's "recent activity," not an archive — capped so an old board
// doesn't carry years of entries forever. Oldest dropped first.
const HISTORY_LIMIT = 200;

/** Appends one entry (stamped with a fresh id/timestamp/author) to a board's
 *  history, dropping the oldest once past HISTORY_LIMIT. `author` defaults to
 *  the original hardcoded "You" — Settings → Appearance's "Your name" field
 *  (task 54) is what actually supplies a real value, via `useBoardStore`. */
export function appendHistory(
  history: ChangeEntry[] | undefined,
  entry: Pick<ChangeEntry, "kind" | "itemIds" | "summary">,
  author: string = "You",
): ChangeEntry[] {
  const next = [...(history ?? []), { id: newId(), at: Date.now(), author, ...entry }];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}

function labelOf(id: string, items: Item[]): string {
  const it = items.find((i) => i.id === id);
  if (!it) return "an item";
  switch (it.type) {
    case "image":
      return it.name || "an image";
    case "palette":
      return it.name || "a palette";
    case "font":
      return it.family || "a font";
    case "section":
      return it.name || "a section";
    case "note":
      return "a note";
    case "shape":
      return "a shape";
    case "line":
      return "a line";
    case "text":
      return "a text label";
    case "drawing":
      return "a drawing";
    case "comment":
      return "a comment";
  }
}

/**
 * A short, human-readable description for one change — "Added a palette",
 * "Moved 3 items". `items` should be whichever item list still has the
 * item(s) in question — the board's items *before* a remove, or *including*
 * the new item for an add (the one case the previous board's items alone
 * don't cover).
 */
export function describeChange(kind: string, itemIds: string[], items: Item[]): string {
  const noun = itemIds.length === 1 ? labelOf(itemIds[0], items) : itemIds.length > 1 ? `${itemIds.length} items` : "";
  switch (kind) {
    case "add":
      return `Added ${noun}`;
    case "remove":
      return `Deleted ${noun}`;
    case "move":
      return `Moved ${noun}`;
    case "arrange":
      return `Rearranged ${noun}`;
    case "update":
      return `Edited ${noun}`;
    case "rename":
      return "Renamed the board";
    case "setSampleText":
      return "Changed the sample text";
    case "group":
      return `Grouped ${noun}`;
    case "ungroup":
      return `Ungrouped ${noun}`;
    case "toggleLock":
      return `Changed lock on ${noun}`;
    case "reorder":
      return "Reordered layers";
    case "restoreSnapshot":
      // In practice store.ts's dispatch wrapper words this one directly
      // (it has the snapshot's own name, which this function's generic
      // itemIds/items lookup can't reach) — this is the fallback for any
      // other caller of describeChange itself, not the one actually used.
      return "Restored an earlier version";
    default:
      return "Changed the board";
  }
}
