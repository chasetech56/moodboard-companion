// Shared logic between the Layers panel's list and its drag-to-reorder math
// (both need "what order are layers shown in", so there's exactly one
// implementation of that).

import type { Item } from "../types";
import { sectionMembership } from "./geometry";

/** The layers panel's display name for an item: an explicit `label`
 *  override always wins (set only by renaming a layer, never by editing the
 *  item's own content); otherwise a sensible per-type default drawn from
 *  the item's existing content field. */
export function layerLabel(item: Item): string {
  if (item.label) return item.label;
  switch (item.type) {
    case "image":
    case "palette":
    case "section":
      return item.name;
    case "font":
      return item.family;
    case "note":
      return item.text ? item.text.slice(0, 40) : "Note";
    case "text":
      return item.text ? item.text.slice(0, 40) : "Text label";
    case "shape":
      return "Rectangle";
    case "line":
      return "Line";
    case "drawing":
      return "Drawing";
    case "comment":
      return item.text ? item.text.slice(0, 40) : "Comment";
  }
}

/** Topmost-first display order: the board's own item order reversed (last
 *  in storage = frontmost = top of the list), with each section immediately
 *  followed by its spatially-contained members (also topmost-first among
 *  themselves) rather than wherever they'd otherwise fall. One flat list —
 *  the panel renders it with a section's members indented, and a reorder
 *  drag splices directly within this same list, then reverses it back to
 *  storage order. */
export function visualOrder(items: Item[]): { order: Item[]; membership: Map<string, string> } {
  const membership = sectionMembership(items);
  const reversed = [...items].reverse();
  const used = new Set<string>();
  const order: Item[] = [];
  for (const it of reversed) {
    if (used.has(it.id)) continue;
    if (it.type === "section") {
      order.push(it);
      used.add(it.id);
      for (const child of reversed) {
        if (!used.has(child.id) && membership.get(child.id) === it.id) {
          order.push(child);
          used.add(child.id);
        }
      }
    } else if (!membership.has(it.id)) {
      order.push(it);
      used.add(it.id);
    }
    // An item that's a section's member but encountered here before its own
    // section was processed is simply skipped — it was already emitted
    // (sections are scanned for *all* their members up front, regardless of
    // the members' own position in `reversed`), or it must belong to a
    // section later in `reversed`, equivalently earlier in the stored array.
  }
  return { order, membership };
}
