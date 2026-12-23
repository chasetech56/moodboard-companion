import { describe, expect, it } from "vitest";
import { keys } from "./platform";

describe("keys", () => {
  it("leaves shortcuts alone on a Mac", () => {
    expect(keys("⌘⇧Z", true)).toBe("⌘⇧Z");
  });

  it("spells out modifiers elsewhere", () => {
    expect(keys("⌘⇧Z", false)).toBe("Ctrl+Shift+Z");
    expect(keys("⌃⌥M", false)).toBe("Ctrl+Alt+M");
    expect(keys("⇧1 / ⇧2", false)).toBe("Shift+1 / Shift+2");
    expect(keys("⌘1–4", false)).toBe("Ctrl+1–4");
    expect(keys("⌘\\", false)).toBe("Ctrl+\\");
  });

  it("handles a spelled-out plus and shortcuts inside a sentence", () => {
    expect(keys("⌘ + scroll", false)).toBe("Ctrl + scroll");
    expect(keys("You can undo this with ⌘Z.", false)).toBe("You can undo this with Ctrl+Z.");
  });
});
