// Alignment/distribution helpers for the Inspector's multi-select panel —
// pure functions over (items, ids) returning position patches, so the
// calling code just dispatches one { type: "arrange", patches } action
// (store.ts) and gets a single undo step, same "compute, then one dispatch"
// shape every other multi-item operation in this app already uses (e.g.
// Canvas.tsx's multi-item drag).
//
// Locked items are skipped (never repositioned), same convention as drag/
// resize/delete elsewhere — but a locked item still counts as part of the
// selection's bounding box for "align to the group", consistent with how a
// locked item still shows up in a marquee/group selection.

import type { Item } from "../types";

export type Patch = { id: string; x: number; y: number };
export type AlignAxis = "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom";

function bbox(items: Item[]) {
  return {
    left: Math.min(...items.map((it) => it.x)),
    right: Math.max(...items.map((it) => it.x + it.w)),
    top: Math.min(...items.map((it) => it.y)),
    bottom: Math.max(...items.map((it) => it.y + it.h)),
  };
}

export function alignItems(items: Item[], ids: string[], axis: AlignAxis): Patch[] {
  const selected = items.filter((it) => ids.includes(it.id));
  const movable = selected.filter((it) => !it.locked);
  if (selected.length < 2 || movable.length === 0) return [];
  const { left, right, top, bottom } = bbox(selected);
  const hMid = (left + right) / 2;
  const vMid = (top + bottom) / 2;
  return movable.map((it) => {
    switch (axis) {
      case "left":
        return { id: it.id, x: left, y: it.y };
      case "right":
        return { id: it.id, x: right - it.w, y: it.y };
      case "hcenter":
        return { id: it.id, x: hMid - it.w / 2, y: it.y };
      case "top":
        return { id: it.id, x: it.x, y: top };
      case "bottom":
        return { id: it.id, x: it.x, y: bottom - it.h };
      case "vcenter":
        return { id: it.id, x: it.x, y: vMid - it.h / 2 };
    }
  });
}

/** Spaces items evenly between the first and last (by position), keeping
 *  the two end items where they already are. Needs 3+ to have a real
 *  "middle" to redistribute. */
export function distributeItems(items: Item[], ids: string[], axis: "horizontal" | "vertical"): Patch[] {
  const selected = items.filter((it) => ids.includes(it.id) && !it.locked);
  if (selected.length < 3) return [];
  if (axis === "horizontal") {
    const sorted = [...selected].sort((a, b) => a.x - b.x);
    const span = sorted[sorted.length - 1].x + sorted[sorted.length - 1].w - sorted[0].x;
    const totalW = sorted.reduce((sum, it) => sum + it.w, 0);
    const gap = (span - totalW) / (sorted.length - 1);
    let cursor = sorted[0].x;
    return sorted.map((it) => {
      const patch = { id: it.id, x: cursor, y: it.y };
      cursor += it.w + gap;
      return patch;
    });
  }
  const sorted = [...selected].sort((a, b) => a.y - b.y);
  const span = sorted[sorted.length - 1].y + sorted[sorted.length - 1].h - sorted[0].y;
  const totalH = sorted.reduce((sum, it) => sum + it.h, 0);
  const gap = (span - totalH) / (sorted.length - 1);
  let cursor = sorted[0].y;
  return sorted.map((it) => {
    const patch = { id: it.id, x: it.x, y: cursor };
    cursor += it.h + gap;
    return patch;
  });
}

/** Arranges the selection into a roughly-square grid, anchored at its
 *  current top-left corner, each column/row sized to its largest member
 *  (so nothing overlaps regardless of mixed item sizes) plus a fixed gap. */
export function tidyToGrid(items: Item[], ids: string[], gap = 24): Patch[] {
  const selected = items.filter((it) => ids.includes(it.id) && !it.locked);
  if (selected.length < 2) return [];
  const originX = Math.min(...selected.map((it) => it.x));
  const originY = Math.min(...selected.map((it) => it.y));
  const cols = Math.ceil(Math.sqrt(selected.length));
  const colWidths: number[] = [];
  const rowHeights: number[] = [];
  selected.forEach((it, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    colWidths[col] = Math.max(colWidths[col] ?? 0, it.w);
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, it.h);
  });
  const colX: number[] = [];
  for (let c = 0, x = originX; c < colWidths.length; c++) {
    colX[c] = x;
    x += colWidths[c] + gap;
  }
  const rowY: number[] = [];
  for (let r = 0, y = originY; r < rowHeights.length; r++) {
    rowY[r] = y;
    y += rowHeights[r] + gap;
  }
  return selected.map((it, i) => ({ id: it.id, x: colX[i % cols], y: rowY[Math.floor(i / cols)] }));
}
