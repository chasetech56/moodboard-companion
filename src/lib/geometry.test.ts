import { describe, expect, it } from "vitest";
import { pointInRect, rectFullyInside, rectOf, rectsOverlap, sectionMembership } from "./geometry";
import type { Item, NoteItem, SectionItem } from "../types";

function note(id: string, x: number, y: number, w: number, h: number): NoteItem {
  return { id, type: "note", x, y, w, h, text: "" };
}

function section(id: string, x: number, y: number, w: number, h: number): SectionItem {
  return { id, type: "section", x, y, w, h, name: "Section" };
}

describe("rectOf", () => {
  it("converts an item's x/y/w/h into a x0/y0/x1/y1 rect", () => {
    expect(rectOf(note("a", 10, 20, 100, 50))).toEqual({ x0: 10, y0: 20, x1: 110, y1: 70 });
  });
});

describe("rectsOverlap", () => {
  it("detects overlapping rects", () => {
    expect(rectsOverlap(rectOf(note("a", 0, 0, 100, 100)), rectOf(note("b", 50, 50, 100, 100)))).toBe(true);
  });

  it("detects non-overlapping rects", () => {
    expect(rectsOverlap(rectOf(note("a", 0, 0, 100, 100)), rectOf(note("b", 200, 200, 100, 100)))).toBe(false);
  });

  it("treats edge-touching rects as not overlapping (strict inequality)", () => {
    expect(rectsOverlap(rectOf(note("a", 0, 0, 100, 100)), rectOf(note("b", 100, 0, 100, 100)))).toBe(false);
  });
});

describe("pointInRect", () => {
  it("includes the rect's own edges", () => {
    const r = rectOf(note("a", 0, 0, 100, 100));
    expect(pointInRect({ x: 0, y: 0 }, r)).toBe(true);
    expect(pointInRect({ x: 100, y: 100 }, r)).toBe(true);
    expect(pointInRect({ x: 50, y: 50 }, r)).toBe(true);
  });

  it("excludes a point outside the rect", () => {
    expect(pointInRect({ x: 101, y: 50 }, rectOf(note("a", 0, 0, 100, 100)))).toBe(false);
  });
});

describe("rectFullyInside", () => {
  it("is true when the inner rect is fully contained", () => {
    const outer = rectOf(section("s", 0, 0, 400, 400));
    const inner = rectOf(note("n", 50, 50, 100, 100));
    expect(rectFullyInside(inner, outer)).toBe(true);
  });

  it("is false when the inner rect partially spills out", () => {
    const outer = rectOf(section("s", 0, 0, 400, 400));
    const inner = rectOf(note("n", 350, 50, 100, 100));
    expect(rectFullyInside(inner, outer)).toBe(false);
  });
});

describe("sectionMembership", () => {
  it("maps an item fully inside a section to that section's id", () => {
    const items: Item[] = [section("s", 0, 0, 400, 400), note("n", 50, 50, 100, 100)];
    const membership = sectionMembership(items);
    expect(membership.get("n")).toBe("s");
  });

  it("leaves an item outside every section unmapped", () => {
    const items: Item[] = [section("s", 0, 0, 100, 100), note("n", 500, 500, 100, 100)];
    expect(sectionMembership(items).has("n")).toBe(false);
  });

  it("never maps a section to another section", () => {
    const items: Item[] = [section("outer", 0, 0, 400, 400), section("inner", 50, 50, 100, 100)];
    expect(sectionMembership(items).has("inner")).toBe(false);
  });

  it("picks the first matching section when two overlap", () => {
    const items: Item[] = [
      section("first", 0, 0, 400, 400),
      section("second", 0, 0, 400, 400),
      note("n", 10, 10, 50, 50),
    ];
    expect(sectionMembership(items).get("n")).toBe("first");
  });
});
