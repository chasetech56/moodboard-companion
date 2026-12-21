// Everything that can sit on a board. Positions and sizes are in board units
// (pixels at 100% zoom).

export type ItemBase = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Pinned items show in Dock and Float modes. */
  pinned?: boolean;
  /** A locked item can't be dragged, resized or deleted until unlocked. */
  locked?: boolean;
  /** Items sharing a groupId move together and are selected as one unit when any member is clicked. */
  groupId?: string;
  /** An override for the Layers panel's display name, independent of
   *  whatever content field (name/text/family) the item already has — same
   *  as a Photoshop layer's name being independent of its content. Renaming
   *  a layer only ever sets this; it never touches the item's own content. */
  label?: string;
  /** Free-text tags (Eagle-style): user-assigned metadata, independent of
   *  any content field. Searchable (lib/search.ts, Home's full-text search)
   *  and filterable on the canvas (Canvas.tsx's tag filter, Inspector's
   *  tags field). Absent or empty means untagged. */
  tags?: string[];
};

export type ImageItem = ItemBase & {
  type: "image";
  /** Full-resolution data URL; used for display until a thumbnail is ready, and always for palette extraction. */
  src: string;
  /** Small (~480px) JPEG data URL for canvas/Dock/Home rendering, so 200+ images stay smooth. Absent until generated. */
  thumbSrc?: string;
  name: string;
  /** 0 (invisible) to 1 (fully opaque). Absent means 1 — lets a reference be dimmed without hiding it (PureRef-style). */
  opacity?: number;
  /** A non-destructive crop: the visible sub-rectangle, as 0..1 fractions of
   *  the original image's own natural width/height. Absent means the full,
   *  uncropped image. `src`/`thumbSrc` are never altered — this is applied
   *  at render/export time only (see `lib/crop.ts`). */
  crop?: { x: number; y: number; w: number; h: number };
  /** The webpage this image was captured from (the capture bookmarklet,
   *  `lib/bookmarklet.ts`, writes it alongside the image to the clipboard;
   *  the Shelf carries it through to whichever board the capture lands on).
   *  Absent for an image added any other way (paste, drop, file picker). */
  sourceUrl?: string;
};

export type NoteItem = ItemBase & {
  type: "note";
  text: string;
  /** Another item this note annotates — a connecting arrow is drawn to it on the canvas. */
  attachedTo?: string;
  /** A custom paper color (see `notePalette` in lib/color.ts), applied
   *  instead of the themed --note-bg/--note-border default. Absent (every
   *  note before this existed) means "use the theme default" — the
   *  ordinary, still fully light/dark-reactive yellow. */
  bg?: string;
  border?: string;
};

export type Swatch = { hex: string; locked: boolean };

export type PaletteItem = ItemBase & {
  type: "palette";
  name: string;
  swatches: Swatch[];
  /** The image this palette was extracted from, if any. */
  sourceId?: string;
};

/** A dashed-border area that visually groups whatever's inside it — not a
 *  real container (items aren't reparented into it), just a spatial marker:
 *  dragging the section also drags whatever's currently inside its bounds,
 *  recomputed fresh each drag rather than persisted like a real group. */
export type SectionItem = ItemBase & {
  type: "section";
  name: string;
};

/** A wireframe rectangle — a plain box, filled or outline-only. */
export type ShapeItem = ItemBase & {
  type: "shape";
  filled: boolean;
  fill: string;
  stroke: string;
};

/** A straight line (or arrow) from the item's own (x, y) corner to
 *  (x + w, y + h) — the box's own resize handle doubles as "drag the line's
 *  end point", so it needs no separate endpoint-dragging UI of its own. */
export type LineItem = ItemBase & {
  type: "line";
  stroke: string;
  arrow: boolean;
};

/** A plain text label for a wireframe — no background or border, unlike a
 *  sticky-note-styled NoteItem. */
export type TextItem = ItemBase & {
  type: "text";
  text: string;
  fontSize: number;
};

/** A freehand pen stroke. Points are fractions (0..1) of the item's own box
 *  at render time, not absolute board coordinates — so the stroke scales
 *  along with the item when it's resized, the same as an image. */
export type DrawingItem = ItemBase & {
  type: "drawing";
  stroke: string;
  /** Pen width in board units. Absent means the original hardcoded default (2.5). */
  strokeWidth?: number;
  points: { x: number; y: number }[];
};

/** Async-collaboration feedback, not design content: a comment left on (or
 *  near) the board, separate from a NoteItem's board content. Never drawn
 *  into a PNG/PDF export (boardRender.ts skips this type on purpose) — a
 *  comment is a meta layer about the board, not part of it. */
export type CommentItem = ItemBase & {
  type: "comment";
  text: string;
  /** Marks feedback as addressed without deleting it — a comment thread's
   *  history is itself useful context, same reasoning ChangeEntry never
   *  deletes past entries (just caps the list). */
  resolved?: boolean;
};

export type FontRole = "heading" | "body" | "accent";

export type FontItem = ItemBase & {
  type: "font";
  family: string;
  role: FontRole;
  weight: number;
  /** Absent/false means upright. Only meaningful if the font has an italic face. */
  italic?: boolean;
  /** Em units, e.g. -0.02 to 0.1. Absent means the browser default (0). */
  letterSpacing?: number;
  /** Unitless line-height multiplier, e.g. 1 to 2. Absent means the card's own default. */
  lineHeight?: number;
};

export type Item = ImageItem | NoteItem | PaletteItem | FontItem | SectionItem | ShapeItem | LineItem | TextItem | DrawingItem | CommentItem;
export type ItemType = Item["type"];

export type View = { x: number; y: number; zoom: number };

export type WindowMode = "board" | "split" | "dock" | "float";

/** One entry in a board's lightweight, capped change log (see
 *  lib/history.ts) — local-only groundwork for collaboration: even a future
 *  state-based merge still needs "what changed, when, by whom" to reason
 *  about ordering and attribution. Not a full replayable event stream — an
 *  "add" action's full item payload (an image's data URL, say) would make
 *  the log balloon to many times the board's own size, so this only keeps a
 *  short description, never the actual before/after data. */
export type ChangeEntry = {
  id: string;
  at: number;
  kind: string;
  itemIds: string[];
  summary: string;
  /** Hardcoded to "You" for now — no accounts/identity yet, per this
   *  project's "local-first... no accounts" decision — but the field exists
   *  now so a real identity later doesn't need a schema migration of its own
   *  to add it. */
  author: string;
};

export type Board = {
  id: string;
  name: string;
  items: Item[];
  /** Shown in every font card, so fonts are judged on real copy. */
  sampleText: string;
  view: View;
  /** Which window mode this board was last viewed in; shown on its Home card. */
  lastMode?: WindowMode;
  /** Format version of this board's own JSON shape — stamped by
   *  lib/schema.ts's migrateBoard on every load/create, bumped only when a
   *  future change to Board/Item's shape needs old boards migrated on load.
   *  Exists so a later sync layer can tell a board written by an older
   *  client apart from the current shape, rather than guessing from field
   *  presence. */
  schemaVersion: number;
  /** A capped, append-only log of recent changes — see lib/history.ts. */
  history?: ChangeEntry[];
};

export type ColorFormat = "hex" | "rgb" | "hsl";
