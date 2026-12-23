import { describe, expect, it } from "vitest";
import { emptyBoard, reducer, type State } from "./store";
import type { Item, NoteItem } from "./types";

function note(id: string, over: Partial<NoteItem> = {}): NoteItem {
  return { id, type: "note", x: 0, y: 0, w: 100, h: 100, text: "", ...over };
}

function stateWith(items: Item[], selectedIds: string[] = []): State {
  return { board: { ...emptyBoard(), items }, selectedIds };
}

describe("reducer: add / update / remove", () => {
  it("add appends the item and optionally selects it", () => {
    const s0 = stateWith([]);
    const s1 = reducer(s0, { type: "add", item: note("a"), select: true });
    expect(s1.board.items.map((i) => i.id)).toEqual(["a"]);
    expect(s1.selectedIds).toEqual(["a"]);
  });

  it("update patches only the matching item", () => {
    const s0 = stateWith([note("a", { text: "old" }), note("b", { text: "other" })]);
    const s1 = reducer(s0, { type: "update", id: "a", patch: { text: "new" } });
    expect((s1.board.items[0] as NoteItem).text).toBe("new");
    expect((s1.board.items[1] as NoteItem).text).toBe("other");
  });

  it("updateMany patches each listed item with its own patch, in one dispatch", () => {
    const s0 = stateWith([note("a", { text: "old-a" }), note("b", { text: "old-b" }), note("c", { text: "untouched" })]);
    const s1 = reducer(s0, {
      type: "updateMany",
      patches: [
        { id: "a", patch: { text: "new-a" } },
        { id: "b", patch: { text: "new-b" } },
      ],
    });
    expect((s1.board.items[0] as NoteItem).text).toBe("new-a");
    expect((s1.board.items[1] as NoteItem).text).toBe("new-b");
    expect((s1.board.items[2] as NoteItem).text).toBe("untouched");
  });

  it("remove drops the given ids and clears their selection", () => {
    const s0 = stateWith([note("a"), note("b")], ["a", "b"]);
    const s1 = reducer(s0, { type: "remove", ids: ["a"] });
    expect(s1.board.items.map((i) => i.id)).toEqual(["b"]);
    expect(s1.selectedIds).toEqual(["b"]);
  });

  it("remove skips a locked item instead of blocking the whole action", () => {
    const s0 = stateWith([note("a", { locked: true }), note("b")]);
    const s1 = reducer(s0, { type: "remove", ids: ["a", "b"] });
    expect(s1.board.items.map((i) => i.id)).toEqual(["a"]);
  });

  it("remove detaches a note whose attached target was just deleted", () => {
    const s0 = stateWith([note("a"), note("b", { attachedTo: "a" })]);
    const s1 = reducer(s0, { type: "remove", ids: ["a"] });
    expect((s1.board.items[0] as NoteItem).attachedTo).toBeUndefined();
  });
});

describe("reducer: move / arrange", () => {
  it("move shifts only the given ids by dx/dy", () => {
    const s0 = stateWith([note("a", { x: 10, y: 10 }), note("b", { x: 0, y: 0 })]);
    const s1 = reducer(s0, { type: "move", ids: ["a"], dx: 5, dy: -5 });
    expect(s1.board.items[0]).toMatchObject({ x: 15, y: 5 });
    expect(s1.board.items[1]).toMatchObject({ x: 0, y: 0 });
  });

  it("arrange sets x/y for every patched item in one dispatch", () => {
    const s0 = stateWith([note("a", { x: 0, y: 0 }), note("b", { x: 0, y: 0 }), note("c", { x: 0, y: 0 })]);
    const s1 = reducer(s0, {
      type: "arrange",
      patches: [{ id: "a", x: 100, y: 200 }, { id: "c", x: 50, y: 60 }],
    });
    expect(s1.board.items[0]).toMatchObject({ x: 100, y: 200 });
    expect(s1.board.items[1]).toMatchObject({ x: 0, y: 0 }); // "b" untouched
    expect(s1.board.items[2]).toMatchObject({ x: 50, y: 60 });
  });
});

describe("reducer: group / ungroup / toggleLock", () => {
  it("group assigns the same fresh groupId to every selected item", () => {
    const s0 = stateWith([note("a"), note("b"), note("c")]);
    const s1 = reducer(s0, { type: "group", ids: ["a", "b"] });
    const [a, b, c] = s1.board.items as NoteItem[];
    expect(a.groupId).toBeDefined();
    expect(a.groupId).toBe(b.groupId);
    expect(c.groupId).toBeUndefined();
  });

  it("ungroup clears groupId only for the given ids", () => {
    const s0 = stateWith([note("a", { groupId: "g1" }), note("b", { groupId: "g1" })]);
    const s1 = reducer(s0, { type: "ungroup", ids: ["a"] });
    expect((s1.board.items[0] as NoteItem).groupId).toBeUndefined();
    expect((s1.board.items[1] as NoteItem).groupId).toBe("g1");
  });

  it("toggleLock locks an unlocked selection", () => {
    const s0 = stateWith([note("a"), note("b")]);
    const s1 = reducer(s0, { type: "toggleLock", ids: ["a", "b"] });
    expect(s1.board.items.every((i) => (i as NoteItem).locked)).toBe(true);
  });

  it("toggleLock unlocks only when every selected item is already locked", () => {
    const allLocked = stateWith([note("a", { locked: true }), note("b", { locked: true })]);
    const s1 = reducer(allLocked, { type: "toggleLock", ids: ["a", "b"] });
    expect(s1.board.items.every((i) => !(i as NoteItem).locked)).toBe(true);

    // A mixed locked/unlocked selection is treated as "not all locked", so it locks everything.
    const mixed = stateWith([note("a", { locked: true }), note("b", { locked: false })]);
    const s2 = reducer(mixed, { type: "toggleLock", ids: ["a", "b"] });
    expect(s2.board.items.every((i) => (i as NoteItem).locked)).toBe(true);
  });
});

describe("reducer: reorder", () => {
  it("reorders items to exactly the given id permutation", () => {
    const s0 = stateWith([note("a"), note("b"), note("c")]);
    const s1 = reducer(s0, { type: "reorder", ids: ["c", "a", "b"] });
    expect(s1.board.items.map((i) => i.id)).toEqual(["c", "a", "b"]);
  });
});

describe("reducer: select / rename / setSampleText / setLastMode / hydrate", () => {
  it("select replaces the selection outright", () => {
    const s0 = stateWith([note("a")], ["a"]);
    const s1 = reducer(s0, { type: "select", ids: ["a", "b"] });
    expect(s1.selectedIds).toEqual(["a", "b"]);
  });

  it("rename only touches the board's name", () => {
    const s0 = stateWith([]);
    const s1 = reducer(s0, { type: "rename", name: "New name" });
    expect(s1.board.name).toBe("New name");
  });

  it("setSampleText only touches the board's sample text", () => {
    const s0 = stateWith([]);
    const s1 = reducer(s0, { type: "setSampleText", text: "Hello" });
    expect(s1.board.sampleText).toBe("Hello");
  });

  it("setLastMode records the window mode", () => {
    const s0 = stateWith([]);
    const s1 = reducer(s0, { type: "setLastMode", mode: "dock" });
    expect(s1.board.lastMode).toBe("dock");
  });

  it("hydrate replaces the whole board and clears selection", () => {
    const s0 = stateWith([note("a")], ["a"]);
    const fresh = emptyBoard("Fresh", "sample");
    const s1 = reducer(s0, { type: "hydrate", board: fresh });
    expect(s1.board).toBe(fresh);
    expect(s1.selectedIds).toEqual([]);
  });
});

describe("reducer: restoreSnapshot", () => {
  it("replaces items/sampleText/view but clears selection and leaves the board's id/name alone", () => {
    const s0 = stateWith([note("a")], ["a"]);
    s0.board.name = "My board";
    const snapshotItems = [note("old-1"), note("old-2")];
    const s1 = reducer(s0, {
      type: "restoreSnapshot",
      items: snapshotItems,
      sampleText: "from the snapshot",
      view: { x: 10, y: 20, zoom: 2 },
      name: "Before the redesign",
    });
    expect(s1.board.items).toBe(snapshotItems);
    expect(s1.board.sampleText).toBe("from the snapshot");
    expect(s1.board.view).toEqual({ x: 10, y: 20, zoom: 2 });
    expect(s1.selectedIds).toEqual([]);
    // Restoring content doesn't touch the board's own identity.
    expect(s1.board.name).toBe("My board");
    expect(s1.board.id).toBe(s0.board.id);
  });

  it("leaves the board's history untouched by the restore itself (appendHistory is a separate dispatch)", () => {
    const s0 = stateWith([note("a")]);
    const s1 = reducer(s0, { type: "restoreSnapshot", items: [], sampleText: "", view: { x: 0, y: 0, zoom: 1 }, name: "Empty" });
    expect(s1.board.history).toBeUndefined();
  });
});

describe("reducer: appendHistory", () => {
  it("appends a stamped entry to the board's (initially absent) history", () => {
    const s0 = stateWith([note("a")]);
    expect(s0.board.history).toBeUndefined();
    const s1 = reducer(s0, { type: "appendHistory", kind: "add", itemIds: ["a"], summary: "Added a note", author: "Ada" });
    expect(s1.board.history).toHaveLength(1);
    expect(s1.board.history![0]).toMatchObject({ kind: "add", itemIds: ["a"], summary: "Added a note", author: "Ada" });
  });

  it("appends onto an existing history rather than replacing it", () => {
    const s0: State = { ...stateWith([note("a")]) };
    s0.board.history = [{ id: "e1", at: 1, kind: "rename", itemIds: [], summary: "Renamed the board", author: "You" }];
    const s1 = reducer(s0, { type: "appendHistory", kind: "remove", itemIds: ["a"], summary: "Deleted a note", author: "You" });
    expect(s1.board.history!.map((e) => e.kind)).toEqual(["rename", "remove"]);
  });

  it("leaves everything else about the board untouched", () => {
    const s0 = stateWith([note("a", { x: 5, y: 5 })]);
    const s1 = reducer(s0, { type: "appendHistory", kind: "move", itemIds: ["a"], summary: "Moved a note", author: "You" });
    expect(s1.board.items).toBe(s0.board.items);
    expect(s1.selectedIds).toBe(s0.selectedIds);
  });
});

describe("reducer: undo/redo are not handled directly", () => {
  it("returns the same state unchanged (handled by useBoardStore's dispatch wrapper instead)", () => {
    const s0 = stateWith([note("a")]);
    expect(reducer(s0, { type: "undo" })).toBe(s0);
    expect(reducer(s0, { type: "redo" })).toBe(s0);
  });
});
