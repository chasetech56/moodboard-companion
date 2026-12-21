import type { Item } from "../types";

export type Rect = { x0: number; y0: number; x1: number; y1: number };

export function rectOf(item: Item): Rect {
  return { x0: item.x, y0: item.y, x1: item.x + item.w, y1: item.y + item.h };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

export function pointInRect(p: { x: number; y: number }, r: Rect): boolean {
  return p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
}

export function rectFullyInside(inner: Rect, outer: Rect): boolean {
  return inner.x0 >= outer.x0 && inner.y0 >= outer.y0 && inner.x1 <= outer.x1 && inner.y1 <= outer.y1;
}

/** Which section (if any) an item's box is fully inside — the same spatial
 *  check Canvas.tsx uses to pull a section's contents along when it's
 *  dragged. A section is never a real container (no parentId anywhere); this
 *  is recomputed fresh from current positions everywhere it's needed,
 *  including the layers panel's folder grouping. If an item's box happens to
 *  sit fully inside more than one overlapping section, it's assigned to
 *  whichever one appears first in `items` — a rare edge case, not special-cased. */
export function sectionMembership(items: Item[]): Map<string, string> {
  const sections = items.filter((it) => it.type === "section");
  const map = new Map<string, string>();
  for (const it of items) {
    if (it.type === "section") continue;
    const parent = sections.find((s) => rectFullyInside(rectOf(it), rectOf(s)));
    if (parent) map.set(it.id, parent.id);
  }
  return map;
}
