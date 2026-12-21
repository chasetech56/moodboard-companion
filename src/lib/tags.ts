import type { Item } from "../types";

/** Case-insensitive, but preserves whichever casing was typed first — same
 *  "don't force a canonical casing" choice as everywhere else in this app
 *  that lets a user type free text (note color names, board names). */
export function normalizeTag(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export type TagCount = { tag: string; count: number };

/** Every distinct tag used anywhere on the board, with how many items carry
 *  it — sorted most-used first, then alphabetically. Powers the tag filter
 *  (Canvas.tsx/TagFilter.tsx) and could back a future tag-cloud UI. */
export function boardTags(items: Item[]): TagCount[] {
  const counts = new Map<string, TagCount>();
  for (const item of items) {
    for (const raw of item.tags ?? []) {
      const key = raw.toLowerCase();
      const existing = counts.get(key);
      if (existing) existing.count++;
      else counts.set(key, { tag: raw, count: 1 });
    }
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Ids of every item carrying the given tag (case-insensitive). */
export function itemsWithTag(items: Item[], tag: string): string[] {
  const key = tag.toLowerCase();
  return items.filter((it) => (it.tags ?? []).some((t) => t.toLowerCase() === key)).map((it) => it.id);
}

/** Adds a tag to an item's own tag list, deduping case-insensitively and
 *  normalizing whitespace — returns a fresh array (never mutates). */
export function addTag(tags: string[] | undefined, raw: string): string[] {
  const tag = normalizeTag(raw);
  const existing = tags ?? [];
  if (!tag || existing.some((t) => t.toLowerCase() === tag.toLowerCase())) return existing;
  return [...existing, tag];
}

export function removeTag(tags: string[] | undefined, tag: string): string[] {
  return (tags ?? []).filter((t) => t.toLowerCase() !== tag.toLowerCase());
}
