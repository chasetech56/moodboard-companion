import { describe, expect, it } from "vitest";
import { appendHistory, describeChange } from "./history";
import type { CommentItem, Item, NoteItem, PaletteItem } from "../types";

function note(id: string, over: Partial<NoteItem> = {}): NoteItem {
  return { id, type: "note", x: 0, y: 0, w: 100, h: 100, text: "", ...over };
}

function comment(id: string): CommentItem {
  return { id, type: "comment", x: 0, y: 0, w: 100, h: 100, text: "feedback" };
}

function palette(id: string, name: string): PaletteItem {
  return { id, type: "palette", x: 0, y: 0, w: 100, h: 100, name, swatches: [] };
}

describe("appendHistory", () => {
  it("appends a stamped entry (fresh id, timestamp, author)", () => {
    const next = appendHistory(undefined, { kind: "add", itemIds: ["a"], summary: "Added a note" });
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ kind: "add", itemIds: ["a"], summary: "Added a note", author: "You" });
    expect(next[0].id).toBeTruthy();
    expect(typeof next[0].at).toBe("number");
  });

  it("uses a given author instead of the \"You\" default", () => {
    const next = appendHistory(undefined, { kind: "add", itemIds: ["a"], summary: "Added a note" }, "Ada");
    expect(next[0].author).toBe("Ada");
  });

  it("keeps appending onto an existing log", () => {
    const first = appendHistory(undefined, { kind: "add", itemIds: ["a"], summary: "Added a note" });
    const second = appendHistory(first, { kind: "remove", itemIds: ["a"], summary: "Deleted a note" });
    expect(second).toHaveLength(2);
    expect(second[0].kind).toBe("add");
    expect(second[1].kind).toBe("remove");
  });

  it("drops the oldest entries once past the cap", () => {
    let history: ReturnType<typeof appendHistory> | undefined;
    for (let i = 0; i < 205; i++) {
      history = appendHistory(history, { kind: "update", itemIds: [`item-${i}`], summary: `Edit ${i}` });
    }
    expect(history).toHaveLength(200);
    // The oldest 5 (item-0..item-4) should have rolled off; the most recent survives.
    expect(history!.some((e) => e.itemIds[0] === "item-0")).toBe(false);
    expect(history![history!.length - 1].itemIds[0]).toBe("item-204");
  });
});

describe("describeChange", () => {
  const items: Item[] = [note("n1"), palette("p1", "Brand colors")];

  it("names a single item by its own label", () => {
    expect(describeChange("add", ["p1"], items)).toBe("Added Brand colors");
    expect(describeChange("remove", ["n1"], items)).toBe("Deleted a note");
  });

  it("describes a comment generically — feedback, not board content", () => {
    expect(describeChange("add", ["c1"], [...items, comment("c1")])).toBe("Added a comment");
  });

  it("falls back to a generic noun for a named item type with no name set", () => {
    const unnamed = palette("p2", "");
    expect(describeChange("add", ["p2"], [unnamed])).toBe("Added a palette");
  });

  it("falls back to a generic noun for an item no longer in the lookup list", () => {
    expect(describeChange("update", ["missing"], items)).toBe("Edited an item");
  });

  it("summarizes a multi-item change by count", () => {
    expect(describeChange("move", ["n1", "p1"], items)).toBe("Moved 2 items");
  });

  it("describes board-level changes with no item ids", () => {
    expect(describeChange("rename", [], items)).toBe("Renamed the board");
    expect(describeChange("setSampleText", [], items)).toBe("Changed the sample text");
    expect(describeChange("reorder", [], items)).toBe("Reordered layers");
  });

  it("falls back to a generic message for restoreSnapshot (store.ts words the real one with the snapshot's name)", () => {
    expect(describeChange("restoreSnapshot", [], items)).toBe("Restored an earlier version");
  });
});
