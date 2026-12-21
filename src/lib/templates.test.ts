import { describe, expect, it } from "vitest";
import { BOARD_TEMPLATES } from "./templates";

describe("BOARD_TEMPLATES", () => {
  it("has unique ids and non-empty name/description for every template", () => {
    const ids = BOARD_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of BOARD_TEMPLATES) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.description.length).toBeGreaterThan(0);
    }
  });

  it("builds at least one item per template, each with a unique id and a valid position/size", () => {
    for (const t of BOARD_TEMPLATES) {
      const items = t.build();
      expect(items.length).toBeGreaterThan(0);
      const ids = items.map((it) => it.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const it of items) {
        expect(Number.isFinite(it.x)).toBe(true);
        expect(Number.isFinite(it.y)).toBe(true);
        expect(it.w).toBeGreaterThan(0);
        expect(it.h).toBeGreaterThan(0);
      }
    }
  });

  it("includes a title text item matching the template's own name", () => {
    for (const t of BOARD_TEMPLATES) {
      const title = t.build().find((it) => it.type === "text");
      expect(title).toBeDefined();
      expect(title!.type === "text" && title!.text).toBe(t.name);
    }
  });

  it("calling build() twice produces fresh ids each time (no shared state)", () => {
    const template = BOARD_TEMPLATES[0];
    const a = template.build().map((it) => it.id);
    const b = template.build().map((it) => it.id);
    expect(a).not.toEqual(b);
  });
});
