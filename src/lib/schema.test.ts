import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION, migrateBoard } from "./schema";
import { emptyBoard } from "../store";

describe("migrateBoard", () => {
  it("stamps a board with no schemaVersion at all (pre-dates the field) as current", () => {
    const legacy = { ...emptyBoard() } as unknown as Record<string, unknown>;
    delete legacy.schemaVersion;
    const migrated = migrateBoard(legacy as Parameters<typeof migrateBoard>[0]);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it("is a no-op for a board already at the current version", () => {
    const board = emptyBoard("My board", "sample");
    const migrated = migrateBoard(board);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.name).toBe("My board");
    expect(migrated.sampleText).toBe("sample");
  });

  it("never mutates the board it was given", () => {
    const board = emptyBoard();
    const before = JSON.stringify(board);
    migrateBoard(board);
    expect(JSON.stringify(board)).toBe(before);
  });
});
