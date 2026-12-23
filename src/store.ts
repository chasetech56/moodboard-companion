import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from "react";
import type { Board, ImageItem, Item, View, WindowMode } from "./types";
import { newId } from "./lib/id";
import { isDesktop } from "./lib/window";
import { imageSize, readFileAsDataUrl } from "./lib/clipboard";
import { createImage } from "./lib/factory";
import { makeThumbnail } from "./lib/thumbnail";
import { appendHistory, describeChange } from "./lib/history";
import { CURRENT_SCHEMA_VERSION, migrateBoard } from "./lib/schema";
import {
  type BoardSummary,
  clearLegacyBoard,
  deleteBoardFromDisk,
  duplicateBoardOnDisk,
  imageFilename,
  importBoardPackage,
  isImageItem,
  isLazyImageSrc,
  listBoardsFromDisk,
  loadBoardFromDisk,
  loadLegacyBoard,
  resolveImageSrc,
  saveBoardToDisk,
  saveThumbnail,
  slugify,
  uniqueBoardName,
} from "./lib/storage";

// Desktop app: each board is a folder in ~/Moodboards/<name>/ (board.json +
// images/), via Rust commands in src-tauri/src/storage.rs. Plain browser
// preview (`npm run dev`, no Tauri) keeps the original localStorage board so
// UI work there still persists across reloads, with no Home screen (there's
// nowhere on disk to list boards from).
const STORAGE_KEY = "moodboard.board.v1";

export type State = { board: Board; selectedIds: string[] };

export type Action =
  | { type: "add"; item: Item; select?: boolean }
  | { type: "update"; id: string; patch: Partial<Item> }
  /** Same as "update", for several items in one undo step — bulk-tagging
   *  from the multi-select Inspector (Inspector.tsx's BulkTagsField), the
   *  one caller today. Each item gets its own patch (not one shared patch),
   *  since e.g. adding a tag means appending to each item's own existing
   *  array, not writing the same value everywhere. */
  | { type: "updateMany"; patches: { id: string; patch: Partial<Item> }[] }
  | { type: "move"; ids: string[]; dx: number; dy: number }
  /** Sets x/y for several items in one undo step — align/distribute/tidy
   *  (lib/align.ts), driven from the Inspector's multi-select panel. */
  | { type: "arrange"; patches: { id: string; x: number; y: number }[] }
  | { type: "remove"; ids: string[] }
  | { type: "select"; ids: string[] }
  | { type: "group"; ids: string[] }
  | { type: "ungroup"; ids: string[] }
  | { type: "toggleLock"; ids: string[] }
  /** Reorders the board's own item array — the sole source of truth for
   *  z-order (last = frontmost). `ids` is a full permutation of every
   *  current item id in its new order; driven by the Layers panel's
   *  drag-to-reorder. */
  | { type: "reorder"; ids: string[] }
  | { type: "setView"; view: View }
  | { type: "setSampleText"; text: string }
  | { type: "rename"; name: string }
  | { type: "setLastMode"; mode: WindowMode }
  | { type: "hydrate"; board: Board }
  /** Replaces the board's content (items/sampleText/view — never its id,
   *  name, schemaVersion or history) with a named snapshot's own
   *  (lib/snapshots.ts) — one undo step, same as any other content edit, so
   *  restoring by accident is a plain ⌘Z away. `name` is only used to word
   *  the resulting history entry ("Restored version \"X\""), not stored on
   *  the board itself. */
  | { type: "restoreSnapshot"; items: Item[]; sampleText: string; view: View; name: string }
  /** Appends one entry to the board's change log (lib/history.ts) — never
   *  dispatched directly by a user action; useBoardStore's dispatch wrapper
   *  issues it once per coalesced "edit burst" (the same boundary the undo
   *  stack already uses), right after the triggering action, via dispatchRaw
   *  so it never itself becomes a second undo step. Deliberately not in
   *  UNDOABLE — undoing a content change shouldn't separately need to undo
   *  "that it got logged." */
  | { type: "appendHistory"; kind: string; itemIds: string[]; summary: string; author: string }
  | { type: "undo" }
  | { type: "redo" };

// Actions that edit board content and so get a history entry. Selection,
// panning/zoom, window mode and loading a board are deliberately excluded —
// undo is for content edits, not navigation.
const UNDOABLE: ReadonlySet<Action["type"]> = new Set([
  "add",
  "update",
  "updateMany",
  "move",
  "arrange",
  "remove",
  "rename",
  "setSampleText",
  "group",
  "ungroup",
  "toggleLock",
  "reorder",
  "restoreSnapshot",
]);
// A burst of edits closer together than this (a drag's pointermoves, a run
// of keystrokes) collapses into one undo step, so undo reverts "the drag" or
// "the sentence you typed", not one pixel or one letter at a time.
const UNDO_COALESCE_MS = 500;
const UNDO_LIMIT = 100;

/** What an undoable action means for the change log — which items it
 *  touched, and under what label describeChange should describe it as.
 *  Returns null for an action with nothing item-level to say (there isn't
 *  one today, but a future UNDOABLE addition might have no item ids to
 *  report yet still want describeChange's board-level fallback). */
function changeFor(action: Action): { kind: string; itemIds: string[] } | null {
  switch (action.type) {
    case "add":
      return { kind: "add", itemIds: [action.item.id] };
    case "update":
      return { kind: "update", itemIds: [action.id] };
    case "updateMany":
      return { kind: "update", itemIds: action.patches.map((p) => p.id) };
    case "move":
      return { kind: "move", itemIds: action.ids };
    case "arrange":
      return { kind: "arrange", itemIds: action.patches.map((p) => p.id) };
    case "remove":
      return { kind: "remove", itemIds: action.ids };
    case "rename":
      return { kind: "rename", itemIds: [] };
    case "setSampleText":
      return { kind: "setSampleText", itemIds: [] };
    case "group":
      return { kind: "group", itemIds: action.ids };
    case "ungroup":
      return { kind: "ungroup", itemIds: action.ids };
    case "toggleLock":
      return { kind: "toggleLock", itemIds: action.ids };
    case "reorder":
      return { kind: "reorder", itemIds: [] };
    case "restoreSnapshot":
      return { kind: "restoreSnapshot", itemIds: [] };
    default:
      return null;
  }
}

export function emptyBoard(name = "Untitled board", sampleText = "The quick brown fox"): Board {
  return { id: newId(), name, items: [], sampleText, view: { x: 0, y: 0, zoom: 1 }, schemaVersion: CURRENT_SCHEMA_VERSION };
}

function loadFromLocalStorage(): Board {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return migrateBoard(JSON.parse(raw) as Board);
  } catch {
    // Corrupt or unavailable storage: start fresh.
  }
  return emptyBoard();
}

/** Exported for unit testing — the reducer itself is pure and holds all of
 *  this app's content-mutation logic (add/move/arrange/remove/group/lock/
 *  reorder); `useBoardStore` is the only other caller, via `useReducer`. */
export function reducer(state: State, action: Action): State {
  const { board } = state;
  switch (action.type) {
    case "add":
      return {
        board: { ...board, items: [...board.items, action.item] },
        selectedIds: action.select ? [action.item.id] : state.selectedIds,
      };
    case "update":
      return {
        ...state,
        board: {
          ...board,
          items: board.items.map((it) => (it.id === action.id ? ({ ...it, ...action.patch } as Item) : it)),
        },
      };
    case "updateMany": {
      const patchById = new Map(action.patches.map((p) => [p.id, p.patch]));
      return {
        ...state,
        board: {
          ...board,
          items: board.items.map((it) => {
            const patch = patchById.get(it.id);
            return patch ? ({ ...it, ...patch } as Item) : it;
          }),
        },
      };
    }
    case "move":
      return {
        ...state,
        board: {
          ...board,
          items: board.items.map((it) =>
            action.ids.includes(it.id) ? { ...it, x: it.x + action.dx, y: it.y + action.dy } : it,
          ),
        },
      };
    case "arrange": {
      const byId = new Map(action.patches.map((p) => [p.id, p]));
      return {
        ...state,
        board: {
          ...board,
          items: board.items.map((it) => {
            const p = byId.get(it.id);
            return p ? { ...it, x: p.x, y: p.y } : it;
          }),
        },
      };
    }
    case "remove": {
      // A locked item can't be deleted until unlocked — skip it rather than
      // blocking the whole action, so deleting a mixed lock/unlocked
      // selection still removes the ones that can go.
      const removable = action.ids.filter((id) => !board.items.find((it) => it.id === id)?.locked);
      const remaining = board.items.filter((it) => !removable.includes(it.id));
      // A note attached to a now-deleted item would otherwise point at
      // nothing — detach it rather than leave a dangling reference.
      const cleaned = remaining.map((it) =>
        it.type === "note" && it.attachedTo && removable.includes(it.attachedTo) ? { ...it, attachedTo: undefined } : it,
      );
      return {
        board: { ...board, items: cleaned },
        selectedIds: state.selectedIds.filter((id) => !removable.includes(id)),
      };
    }
    case "select":
      return { ...state, selectedIds: action.ids };
    case "group": {
      const groupId = newId();
      return {
        ...state,
        board: { ...board, items: board.items.map((it) => (action.ids.includes(it.id) ? { ...it, groupId } : it)) },
      };
    }
    case "ungroup":
      return {
        ...state,
        board: {
          ...board,
          items: board.items.map((it) => (action.ids.includes(it.id) ? { ...it, groupId: undefined } : it)),
        },
      };
    case "toggleLock": {
      const allLocked = action.ids.every((id) => board.items.find((it) => it.id === id)?.locked);
      return {
        ...state,
        board: {
          ...board,
          items: board.items.map((it) => (action.ids.includes(it.id) ? { ...it, locked: !allLocked } : it)),
        },
      };
    }
    case "reorder": {
      const byId = new Map(board.items.map((it) => [it.id, it]));
      return { ...state, board: { ...board, items: action.ids.map((id) => byId.get(id)!) } };
    }
    case "setView":
      return { ...state, board: { ...board, view: action.view } };
    case "setSampleText":
      return { ...state, board: { ...board, sampleText: action.text } };
    case "rename":
      return { ...state, board: { ...board, name: action.name } };
    case "setLastMode":
      return { ...state, board: { ...board, lastMode: action.mode } };
    case "hydrate":
      return { board: action.board, selectedIds: [] };
    case "restoreSnapshot":
      return {
        board: { ...board, items: action.items, sampleText: action.sampleText, view: action.view },
        selectedIds: [],
      };
    case "appendHistory":
      return {
        ...state,
        board: {
          ...board,
          history: appendHistory(board.history, { kind: action.kind, itemIds: action.itemIds, summary: action.summary }, action.author),
        },
      };
    case "undo":
    case "redo":
      // Intercepted by useBoardStore's dispatch wrapper before reaching here.
      return state;
  }
}

/**
 * Boards saved before thumbnails existed have images with no `thumbSrc`.
 * Generate and persist one for each, quietly, in the background — not
 * undoable (it's a backfill, not an edit) and not worth blocking on.
 */
async function backfillThumbnails(folder: string, images: ImageItem[], dispatch: Dispatch<Action>): Promise<void> {
  for (const item of images) {
    if (item.thumbSrc) continue;
    try {
      // A lazy (not yet loaded) image has no decoded bytes in memory to make
      // a thumbnail from — resolve it to its real data URL first. That fetch
      // already paid the cost of reading the file, so `src` is upgraded in
      // the same patch rather than lazily resolving it again later.
      const lazy = isLazyImageSrc(item.src);
      const full = lazy ? await resolveImageSrc(folder, item) : item.src.startsWith("data:") ? item.src : null;
      if (!full) continue; // a remote http(s) link, or missing from disk — nothing to generate a thumbnail from
      const thumbSrc = await makeThumbnail(full);
      const filename = lazy ? item.src.slice("images/".length) : imageFilename(item);
      await saveThumbnail(folder, filename, thumbSrc);
      dispatch({ type: "update", id: item.id, patch: lazy ? { thumbSrc, src: full } : { thumbSrc } });
    } catch (err) {
      console.warn(`Could not backfill a thumbnail for ${item.name}`, err);
    }
  }
}

/**
 * Resolves one image item's lazy `"images/<file>"` src to its real data URL,
 * in place — used when something on screen actually needs full resolution
 * (shown large, exported, or has its colors extracted), not before. Dispatches
 * via the raw reducer, bypassing undo history: this is an internal detail of
 * how the image gets to the screen, not a content edit a user would expect
 * to undo (same reasoning as `backfillThumbnails` above). De-duped per id so
 * a zoom gesture that re-renders the same image many times while its fetch
 * is still in flight doesn't start a second one.
 */
function useFullImageResolver(stateRef: { current: State }, folderRef: { current: string | null }, dispatchRaw: Dispatch<Action>) {
  const resolvingRef = useRef<Set<string>>(new Set());
  return useCallback((id: string) => {
    if (!isDesktop || resolvingRef.current.has(id)) return;
    const item = stateRef.current.board.items.find((it) => it.id === id);
    const folder = folderRef.current;
    if (!item || item.type !== "image" || !folder || !isLazyImageSrc(item.src)) return;
    resolvingRef.current.add(id);
    resolveImageSrc(folder, item)
      .then((src) => {
        if (src) dispatchRaw({ type: "update", id, patch: { src } });
      })
      .catch((err) => console.warn(`Could not load the full-resolution image for ${item.name}`, err))
      .finally(() => resolvingRef.current.delete(id));
  }, [stateRef, folderRef, dispatchRaw]);
}

export type SaveStatus = "saved" | "saving" | "error";

export type StoreMeta = {
  loaded: boolean;
  error: string | null;
  clearError: () => void;
  saveStatus: SaveStatus;
  /** Resolves one image's lazy src to its full resolution — see `useFullImageResolver`. */
  resolveFullImage: (id: string) => void;
  /** Flushes a pending debounced autosave immediately instead of waiting out
   *  the 400ms — the File menu's "Save All" (task 48), and "Export board
   *  package" (task 50), which awaits the returned promise so the archive
   *  it zips reflects the just-flushed save, not a stale on-disk copy from
   *  up to 400ms ago. Resolves immediately (a no-op) if nothing is
   *  currently pending — including the rare case where a save is already
   *  mid-flight with nothing newly queued, the same narrow race task 48's
   *  "Save All" already accepted without resolving it fully. */
  flushSave: () => Promise<void>;
};

/**
 * Loads and autosaves one board. On desktop, `folder` names which board
 * under ~/Moodboards to load (the Home screen picks it); in the browser
 * preview there's no disk, so it's ignored in favour of the one
 * localStorage board. `displayName` (Settings → Appearance's "Your name")
 * is what a new history entry records as its author — blank/omitted falls
 * back to the original "You".
 */
export function useBoardStore(folder: string, displayName?: string) {
  const [state, dispatchRaw] = useReducer(reducer, undefined, () => ({
    board: isDesktop ? emptyBoard() : loadFromLocalStorage(),
    selectedIds: [],
  }));
  const [loaded, setLoaded] = useState(!isDesktop);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const folderRef = useRef<string | null>(isDesktop ? folder : null);
  const savedImageIdsRef = useRef<Set<string>>(new Set());
  const pastRef = useRef<Board[]>([]);
  const futureRef = useRef<Board[]>([]);
  const lastEditAtRef = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const resolveFullImage = useFullImageResolver(stateRef, folderRef, dispatchRaw);

  const dispatch = useCallback(
    (action: Action) => {
      if (action.type === "undo") {
        const previous = pastRef.current.pop();
        if (previous) {
          futureRef.current.push(state.board);
          dispatchRaw({ type: "hydrate", board: previous });
        }
        return;
      }
      if (action.type === "redo") {
        const next = futureRef.current.pop();
        if (next) {
          pastRef.current.push(state.board);
          dispatchRaw({ type: "hydrate", board: next });
        }
        return;
      }
      if (UNDOABLE.has(action.type)) {
        const now = Date.now();
        const isNewEditBurst = now - lastEditAtRef.current > UNDO_COALESCE_MS;
        if (isNewEditBurst) {
          pastRef.current.push(state.board);
          if (pastRef.current.length > UNDO_LIMIT) pastRef.current.shift();
          futureRef.current = [];
        }
        lastEditAtRef.current = now;
        dispatchRaw(action);
        // One history entry per edit burst, not per dispatch — a drag fires
        // many "move" actions a frame apart; logging only the first of each
        // burst keeps the log readable ("Moved 3 items", not forty of them)
        // and mirrors the exact boundary the undo stack already uses above.
        if (isNewEditBurst) {
          const change = changeFor(action);
          if (change) {
            const lookupItems = action.type === "add" ? [...state.board.items, action.item] : state.board.items;
            // restoreSnapshot's own name is only known to the action, not
            // describeChange's generic per-kind switch — worded directly
            // here rather than threading one more optional parameter through
            // every other call site that doesn't need it.
            const summary =
              action.type === "restoreSnapshot" ? `Restored version "${action.name}"` : describeChange(change.kind, change.itemIds, lookupItems);
            const author = displayName?.trim() || "You";
            dispatchRaw({ type: "appendHistory", kind: change.kind, itemIds: change.itemIds, summary, author });
          }
        }
        return;
      }
      dispatchRaw(action);
    },
    [state.board, displayName],
  );

  // Desktop only: load this board from ~/Moodboards/<folder>/.
  useEffect(() => {
    if (!isDesktop) return;
    let cancelled = false;
    (async () => {
      try {
        const disk = await loadBoardFromDisk(folder);
        if (cancelled) return;
        if (disk) {
          folderRef.current = disk.folder;
          savedImageIdsRef.current = new Set(disk.board.items.filter(isImageItem).map((i) => i.id));
          dispatchRaw({ type: "hydrate", board: disk.board });
          void backfillThumbnails(disk.folder, disk.board.items.filter(isImageItem), dispatchRaw);
        }
        // disk === null shouldn't happen (the Home screen only passes folders
        // it just listed or just created); if it does, the autosave effect
        // below will (re)create the folder from the placeholder empty board.
      } catch (err) {
        console.error("Could not load the board from disk", err);
        if (!cancelled) setError("Couldn't load this board from disk.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [folder]);

  // The scheduled (not-yet-fired) autosave timer, if any — null once it has
  // actually run, whether that's the debounce settling naturally or
  // `flushSave` running it early. This is what lets `flushSave` tell "a save
  // is genuinely pending" apart from "already saved, nothing to do."
  const saveTimeoutRef = useRef<number | null>(null);

  const runSave = useCallback((): Promise<void> => {
    saveTimeoutRef.current = null;
    setSaveStatus("saving");
    if (isDesktop) {
      return saveBoardToDisk(stateRef.current.board, folderRef.current, savedImageIdsRef.current)
        .then((savedFolder) => {
          folderRef.current = savedFolder;
          savedImageIdsRef.current = new Set(stateRef.current.board.items.filter(isImageItem).map((i) => i.id));
          setSaveStatus("saved");
        })
        .catch((err) => {
          console.error("Could not save the board to disk", err);
          setError("Couldn't save your board.");
          setSaveStatus("error");
        });
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current.board));
      setSaveStatus("saved");
    } catch (err) {
      console.warn("Could not save board (storage may be full)", err);
      setSaveStatus("error");
    }
    return Promise.resolve();
  }, []);

  // Autosave, debounced so dragging doesn't write on every frame. The status
  // this tracks (for the top bar's "Saved"/"Saving…" indicator) flips to
  // "saving" only once the debounce settles and a save actually starts, not
  // on every keystroke/drag frame in between.
  useEffect(() => {
    if (!loaded) return;
    const t = window.setTimeout(runSave, 400);
    saveTimeoutRef.current = t;
    return () => window.clearTimeout(t);
  }, [state.board, loaded, runSave]);

  // File menu → "Save All" (task 48). There's only ever one board mounted
  // at a time (tabs remount `BoardScreen` per folder rather than keeping
  // every open board's state live, per task 38), so "all open boards"
  // reduces to "this one" — this just runs the pending autosave now instead
  // of waiting out its debounce, for the moment right before quitting or
  // switching away matters more than the usual "dragging shouldn't write on
  // every frame" reasoning above.
  const flushSave = useCallback((): Promise<void> => {
    if (saveTimeoutRef.current === null) return Promise.resolve();
    window.clearTimeout(saveTimeoutRef.current);
    return runSave();
  }, [runSave]);

  const meta: StoreMeta = { loaded, error, clearError: () => setError(null), saveStatus, resolveFullImage, flushSave };
  return [state, dispatch, meta] as const;
}

/**
 * Builds the count/search-field part of a freshly-created board's synthetic
 * `BoardSummary` straight from its own items, instead of assuming "a new
 * board's only items are whatever images were just imported" — true before
 * board templates existed, no longer true once a template can add palettes/
 * fonts/sections/notes too. Mirrors `extract_search_fields` (storage.rs)
 * closely enough for an optimistic entry; the next real `list_boards` call
 * is still the source of truth.
 */
function summarize(items: Item[]) {
  return {
    imageCount: items.filter((it) => it.type === "image").length,
    paletteCount: items.filter((it) => it.type === "palette").length,
    fontCount: items.filter((it) => it.type === "font").length,
    notes: items.filter((it): it is Item & { type: "note" } => it.type === "note" && it.text.trim() !== "").map((it) => it.text),
    colors: items.filter((it): it is Item & { type: "palette" } => it.type === "palette").flatMap((it) => it.swatches.map((s) => s.hex)),
    fonts: items.filter((it): it is Item & { type: "font" } => it.type === "font").map((it) => it.family),
    images: items.filter((it): it is Item & { type: "image" } => it.type === "image").map((it) => it.name),
    sections: items.filter((it): it is Item & { type: "section" } => it.type === "section").map((it) => it.name),
    tags: items.flatMap((it) => it.tags ?? []),
    comments: items.filter((it): it is Item & { type: "comment" } => it.type === "comment" && it.text.trim() !== "").map((it) => it.text),
    texts: items.filter((it): it is Item & { type: "text" } => it.type === "text" && it.text.trim() !== "").map((it) => it.text),
  };
}

export type BoardListMeta = {
  boards: BoardSummary[];
  loading: boolean;
  error: string | null;
  createBoard: (files?: File[], sampleText?: string, templateItems?: Item[]) => Promise<{ folder: string; name: string }>;
  duplicateBoard: (folder: string) => Promise<void>;
  deleteBoard: (folder: string) => Promise<void>;
  /** "Import board package…" — null if the user cancelled the Open dialog. */
  importBoard: () => Promise<{ folder: string; name: string } | null>;
};

/**
 * The Home screen's board list: reads ~/Moodboards, migrating the old
 * browser-storage board into it the first time there's nothing on disk yet.
 * Browser preview has no Home screen, so this never runs there.
 */
export function useBoardList(): BoardListMeta {
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let list = await listBoardsFromDisk();
        if (list.length === 0) {
          const legacy = loadLegacyBoard();
          if (legacy) {
            await saveBoardToDisk(legacy, null, new Set());
            clearLegacyBoard();
            list = await listBoardsFromDisk();
          }
        }
        if (!cancelled) setBoards(list);
      } catch (err) {
        console.error("Could not read boards from disk", err);
        if (!cancelled) setError("Couldn't read your boards from disk.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const createBoard = useCallback(async (files?: File[], sampleText?: string, templateItems?: Item[]) => {
    const name = uniqueBoardName(boards.map((b) => b.folder), "Untitled board");
    const board = emptyBoard(name, sampleText);
    if (templateItems) board.items.push(...templateItems);
    let offset = 0;
    for (const file of files ?? []) {
      const src = await readFileAsDataUrl(file);
      board.items.push(createImage(offset, offset, src, file.name, await imageSize(src)));
      offset += 32;
    }
    const folder = await saveBoardToDisk(board, null, new Set());
    setBoards((prev) => [{ folder, name, modifiedMs: Date.now(), lastMode: "board", thumbFile: null, ...summarize(board.items) }, ...prev]);
    return { folder, name };
  }, [boards]);

  // Home's board-card hover actions. Both update `boards` locally rather
  // than re-reading the whole list from disk — same "optimistic, not a
  // refetch" pattern `createBoard` above already uses.
  const duplicateBoard = useCallback(
    async (folder: string) => {
      const source = boards.find((b) => b.folder === folder);
      if (!source) return;
      const newName = uniqueBoardName(boards.map((b) => b.folder), `${source.name} copy`);
      const newFolder = await duplicateBoardOnDisk(folder, slugify(newName), newName);
      setBoards((prev) => [{ ...source, folder: newFolder, name: newName, modifiedMs: Date.now() }, ...prev]);
    },
    [boards],
  );

  const deleteBoard = useCallback(async (folder: string) => {
    await deleteBoardFromDisk(folder);
    setBoards((prev) => prev.filter((b) => b.folder !== folder));
  }, []);

  // "Import board package…" (task 50) — the new board is created on disk
  // entirely by `import_board_package` (package.rs), which returns a real,
  // fully-summarized `BoardSummary` for it (not a synthetic guess like
  // `createBoard`/`duplicateBoard` above build), so this just adds that to
  // the list — same "optimistic, not a refetch" pattern as the other two.
  const importBoard = useCallback(async () => {
    const summary = await importBoardPackage();
    if (!summary) return null;
    setBoards((prev) => [summary, ...prev]);
    return { folder: summary.folder, name: summary.name };
  }, []);

  return { boards, loading, error, createBoard, duplicateBoard, deleteBoard, importBoard };
}
