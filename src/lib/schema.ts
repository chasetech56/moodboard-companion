// Schema versioning for a saved board — not a visible feature on its own,
// but the piece of groundwork a future sync/merge layer needs to tell a
// board written by an older client apart from the current shape, and the
// one place a future field migration would go. Bump CURRENT_SCHEMA_VERSION
// whenever a change to Board/Item's own shape would need an old board
// rewritten on load, add the migration step inside migrateBoard, and only
// then — a version bump with no matching migration just means "newer app,
// boards look the same," which is never useful on its own.

import type { Board } from "../types";

export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Stamps a freshly-created or freshly-loaded board with the current schema
 * version, running it through whatever migration its own (possibly absent)
 * version still needs. A board with no `schemaVersion` predates this field
 * entirely — every board shipped before this existed already matches
 * version 1's shape, so it's treated as version 1 with nothing to actually
 * migrate; this only establishes where that logic goes once there's a
 * version 2.
 */
export function migrateBoard(board: Board): Board {
  // const from = board.schemaVersion ?? 1;
  // Future: if (from < 2) board = migrateV1ToV2(board);
  return { ...board, schemaVersion: CURRENT_SCHEMA_VERSION };
}
