import { describe, expect, it } from "vitest";
import { layerLabel, visualOrder } from "./layers";
import type { CommentItem, Item, NoteItem, PaletteItem, SectionItem } from "../types";

function note(id: string, x = 0, y = 0, w = 100, h = 100, text = ""): NoteItem {
  return { id, type: "note", x, y, w, h, text };
}

function comment(id: string, text = ""): CommentItem {
  return { id, type: "comment", x: 0, y: 0, w: 100, h: 100, text };
}

function section(id: string, x: number, y: number, w: number, h: number): SectionItem {
  return { id, type: "section", x, y, w, h, name: "My Section" };
}

function palette(id: string): PaletteItem {
  return { id, type: "palette", x: 0, y: 0, w: 100, h: 100, name: "My Palette", swatches: [] };
}

describe("layerLabel", () => {
  it("prefers an explicit label over any content field", () => {
    const item: Item = { ...note("n", 0, 0, 100, 100, "hello"), label: "Custom name" };
    expect(layerLabel(item)).toBe("Custom name");
  });

  it("falls back to the item's own name/text/family per type", () => {
    expect(layerLabel(palette("p"))).toBe("My Palette");
    expect(layerLabel(section("s", 0, 0, 100, 100))).toBe("My Section");
    expect(layerLabel(note("n", 0, 0, 100, 100, "hello"))).toBe("hello");
  });

  it("falls back to a generic placeholder for empty content", () => {
    expect(layerLabel(note("n"))).toBe("Note");
    expect(layerLabel(comment("c"))).toBe("Comment");
  });

  it("falls back to the comment's own text when present", () => {
    expect(layerLabel(comment("c", "needs a bigger logo"))).toBe("needs a bigger logo");
  });

  it("truncates a long note/text to 40 characters", () => {
    const long = "x".repeat(60);
    expect(layerLabel(note("n", 0, 0, 100, 100, long)).length).toBe(40);
  });
});

describe("visualOrder", () => {
  it("reverses storage order so the last (frontmost) item is first", () => {
    const items: Item[] = [note("a"), note("b"), note("c")];
    const { order } = visualOrder(items);
    expect(order.map((i) => i.id)).toEqual(["c", "b", "a"]);
  });

  it("places a section immediately followed by its contained members", () => {
    const items: Item[] = [
      note("outside", 500, 500, 50, 50),
      note("inside1", 10, 10, 50, 50),
      section("s", 0, 0, 400, 400),
      note("inside2", 20, 20, 50, 50),
    ];
    const { order } = visualOrder(items);
    // storage order reversed: inside2, s, inside1, outside
    // but "s" pulls its members (inside1, inside2) right after it, in their own reversed order
    expect(order.map((i) => i.id)).toEqual(["s", "inside2", "inside1", "outside"]);
  });

  it("reports which section each member belongs to", () => {
    const items: Item[] = [note("inside", 10, 10, 50, 50), section("s", 0, 0, 400, 400)];
    const { membership } = visualOrder(items);
    expect(membership.get("inside")).toBe("s");
  });
});
