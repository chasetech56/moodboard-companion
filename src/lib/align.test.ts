import { describe, expect, it } from "vitest";
import { alignItems, distributeItems, tidyToGrid } from "./align";
import type { Item, NoteItem } from "../types";

function note(id: string, x: number, y: number, w: number, h: number, locked = false): NoteItem {
  return { id, type: "note", x, y, w, h, text: "", locked };
}

describe("alignItems", () => {
  const items: Item[] = [note("a", 100, 100, 150, 100), note("b", 400, 260, 150, 100), note("c", 700, 420, 150, 100)];

  it("returns nothing for fewer than two selected", () => {
    expect(alignItems(items, ["a"], "left")).toEqual([]);
    expect(alignItems(items, [], "left")).toEqual([]);
  });

  it("aligns left to the selection's own leftmost edge", () => {
    const patches = alignItems(items, ["b", "c"], "left");
    expect(patches).toEqual([
      { id: "b", x: 400, y: 260 },
      { id: "c", x: 400, y: 420 },
    ]);
  });

  it("aligns right to the selection's own rightmost edge", () => {
    const patches = alignItems(items, ["a", "b"], "right");
    // a: 100+150=250, b: 400+150=550 -> right edge is 550
    expect(patches.find((p) => p.id === "a")).toEqual({ id: "a", x: 400, y: 100 });
    expect(patches.find((p) => p.id === "b")).toEqual({ id: "b", x: 400, y: 260 });
  });

  it("horizontally centers on the selection's own midpoint", () => {
    const patches = alignItems(items, ["a", "b"], "hcenter");
    // bbox: left=100, right=550 -> hMid=325
    expect(patches.find((p) => p.id === "a")!.x).toBeCloseTo(325 - 150 / 2);
    expect(patches.find((p) => p.id === "b")!.x).toBeCloseTo(325 - 150 / 2);
  });

  it("aligns top/bottom/vcenter on the y axis only, leaving x untouched", () => {
    const top = alignItems(items, ["a", "b"], "top");
    expect(top.find((p) => p.id === "a")).toEqual({ id: "a", x: 100, y: 100 });
    expect(top.find((p) => p.id === "b")).toEqual({ id: "b", x: 400, y: 100 });
  });

  it("still uses a locked item's box for the bounding box, but never moves it", () => {
    const withLocked: Item[] = [note("a", 100, 100, 150, 100, true), note("b", 400, 260, 150, 100)];
    const patches = alignItems(withLocked, ["a", "b"], "left");
    expect(patches).toEqual([{ id: "b", x: 100, y: 260 }]);
  });

  it("returns nothing when every selected item is locked", () => {
    const allLocked: Item[] = [note("a", 100, 100, 150, 100, true), note("b", 400, 260, 150, 100, true)];
    expect(alignItems(allLocked, ["a", "b"], "left")).toEqual([]);
  });
});

describe("distributeItems", () => {
  it("returns nothing for fewer than three items", () => {
    const items: Item[] = [note("a", 0, 0, 100, 100), note("b", 500, 0, 100, 100)];
    expect(distributeItems(items, ["a", "b"], "horizontal")).toEqual([]);
  });

  it("spaces three items evenly between the first and last, by position", () => {
    const items: Item[] = [note("a", 0, 0, 100, 100), note("b", 1000, 0, 100, 100), note("c", 300, 0, 100, 100)];
    const patches = distributeItems(items, ["a", "b", "c"], "horizontal");
    // sorted by x: a(0..100), c(300..400), b(1000..1100) -> span 1100, totalW 300, gap = (1100-300)/2 = 400
    const byId = Object.fromEntries(patches.map((p) => [p.id, p]));
    expect(byId.a.x).toBe(0);
    expect(byId.c.x).toBe(500); // a.x(0) + a.w(100) + gap(400)
    expect(byId.b.x).toBe(1000); // c.x(500) + c.w(100) + gap(400)
  });

  it("distributes vertically the same way", () => {
    const items: Item[] = [note("a", 0, 0, 100, 100), note("b", 0, 1000, 100, 100), note("c", 0, 300, 100, 100)];
    const patches = distributeItems(items, ["a", "b", "c"], "vertical");
    const byId = Object.fromEntries(patches.map((p) => [p.id, p]));
    expect(byId.a.y).toBe(0);
    expect(byId.c.y).toBe(500);
    expect(byId.b.y).toBe(1000);
  });

  it("excludes locked items from the selection entirely", () => {
    const items: Item[] = [
      note("a", 0, 0, 100, 100),
      note("b", 1000, 0, 100, 100),
      note("c", 300, 0, 100, 100, true),
    ];
    expect(distributeItems(items, ["a", "b", "c"], "horizontal")).toEqual([]);
  });
});

describe("tidyToGrid", () => {
  it("returns nothing for fewer than two items", () => {
    expect(tidyToGrid([note("a", 0, 0, 100, 100)], ["a"])).toEqual([]);
  });

  it("arranges four same-size items into a 2x2 grid anchored at the top-left", () => {
    const items: Item[] = [
      note("a", 500, 500, 100, 100),
      note("b", 10, 10, 100, 100),
      note("c", 200, 300, 100, 100),
      note("d", 0, 0, 100, 100),
    ];
    const patches = tidyToGrid(items, ["a", "b", "c", "d"], 20);
    const byId = Object.fromEntries(patches.map((p) => [p.id, p]));
    const originX = 0; // min x across the selection
    const originY = 0; // min y across the selection
    expect(byId.a).toEqual({ id: "a", x: originX, y: originY });
    expect(byId.b).toEqual({ id: "b", x: originX + 120, y: originY });
    expect(byId.c).toEqual({ id: "c", x: originX, y: originY + 120 });
    expect(byId.d).toEqual({ id: "d", x: originX + 120, y: originY + 120 });
  });

  it("sizes each column/row to its largest member so mixed sizes never overlap", () => {
    const items: Item[] = [note("big", 0, 0, 300, 50), note("small", 0, 0, 50, 50), note("c", 0, 0, 50, 200)];
    const patches = tidyToGrid(items, ["big", "small", "c"], 10);
    const byId = Object.fromEntries(patches.map((p) => [p.id, p]));
    // cols = ceil(sqrt(3)) = 2 -> row0: big(col0), small(col1); row1: c(col0)
    expect(byId.c.x).toBe(byId.big.x); // same column as "big"
    expect(byId.c.y).toBe(byId.big.y + 50 + 10); // below row 0, sized to row 0's tallest (50)
  });
});
