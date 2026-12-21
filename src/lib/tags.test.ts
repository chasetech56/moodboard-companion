import { describe, expect, it } from "vitest";
import { addTag, boardTags, itemsWithTag, normalizeTag, removeTag } from "./tags";
import type { Item, NoteItem } from "../types";

function note(id: string, tags?: string[]): NoteItem {
  return { id, type: "note", x: 0, y: 0, w: 100, h: 60, text: "", tags };
}

describe("normalizeTag", () => {
  it("trims and collapses internal whitespace", () => {
    expect(normalizeTag("  moodboard   reference  ")).toBe("moodboard reference");
  });
});

describe("addTag", () => {
  it("adds to an empty/undefined list", () => {
    expect(addTag(undefined, "reference")).toEqual(["reference"]);
  });

  it("dedupes case-insensitively, keeping the first-seen casing", () => {
    expect(addTag(["Reference"], "reference")).toEqual(["Reference"]);
  });

  it("ignores an empty/whitespace-only tag", () => {
    expect(addTag(["a"], "   ")).toEqual(["a"]);
  });
});

describe("removeTag", () => {
  it("removes case-insensitively", () => {
    expect(removeTag(["Reference", "Logo"], "reference")).toEqual(["Logo"]);
  });

  it("is a no-op on an absent tag", () => {
    expect(removeTag(["Logo"], "reference")).toEqual(["Logo"]);
  });
});

describe("boardTags", () => {
  const items: Item[] = [note("1", ["Reference", "Logo"]), note("2", ["reference"]), note("3", ["Logo"]), note("4", undefined)];

  it("counts case-insensitively but reports the first-seen casing", () => {
    const tags = boardTags(items);
    expect(tags.find((t) => t.tag === "Reference")?.count).toBe(2);
    expect(tags.find((t) => t.tag === "Logo")?.count).toBe(2);
  });

  it("sorts by count descending, then alphabetically", () => {
    const withThird: Item[] = [...items, note("5", ["Accent"])];
    const tags = boardTags(withThird);
    expect(tags.map((t) => t.tag)).toEqual(["Logo", "Reference", "Accent"]);
  });

  it("returns nothing for a board with no tags", () => {
    expect(boardTags([note("1")])).toEqual([]);
  });
});

describe("itemsWithTag", () => {
  const items: Item[] = [note("1", ["Reference"]), note("2", ["logo"]), note("3", ["reference", "logo"])];

  it("matches case-insensitively", () => {
    expect(itemsWithTag(items, "REFERENCE")).toEqual(["1", "3"]);
  });

  it("returns an empty list for a tag nothing carries", () => {
    expect(itemsWithTag(items, "nope")).toEqual([]);
  });
});
