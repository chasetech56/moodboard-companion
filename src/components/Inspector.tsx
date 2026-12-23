import { useState, type Dispatch } from "react";
import {
  AlignHorizontalDistributeCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignVerticalDistributeCenter,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  CheckCircle2,
  Copy,
  Crop as CropIcon,
  Group,
  History,
  LayoutGrid,
  Link,
  Lock,
  LockOpen,
  Palette as PaletteIcon,
  Pin,
  Pipette,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Ungroup,
  Unlink,
  X,
} from "lucide-react";
import { alignItems, distributeItems, tidyToGrid, type AlignAxis } from "../lib/align";
import type { Action } from "../store";
import type { Board, ColorFormat, FontItem, FontRole, Item, PaletteItem } from "../types";
import { contrastRatio, contrastVerdict, formatColor, notePalette, paletteAsCss } from "../lib/color";
import { addTag, boardTags, removeTag } from "../lib/tags";
import { suggestColors } from "../lib/paletteSuggest";
import { keys } from "../lib/platform";
import { closestWeight, findFontMeta, useFontCatalog, type FontFamilyMeta } from "../lib/fonts";
import {
  exportBoardAsHtml,
  exportBoardAsPdf,
  exportBoardAsPng,
  exportBoardPackage,
  exportPaletteAsAse,
  exportPaletteAsCssFile,
  exportPaletteAsJson,
} from "../lib/export";
import { ColorField } from "./ColorField";
import { FontPicker } from "./FontPicker";
import { LayersPanel } from "./LayersPanel";
import { ActivityPanel } from "./ActivityPanel";

const ALL_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

/** A short label for "attached to ___" / picking a target — the family for a
 *  font, the name for an image/palette, or just "Note" (notes have no title). */
function describeItem(it: Item): string {
  if (it.type === "font") return it.family;
  if (it.type === "image" || it.type === "palette" || it.type === "section") return it.name;
  if (it.type === "shape") return "Rectangle";
  if (it.type === "line") return "Line";
  if (it.type === "text") return it.text ? `"${it.text}"` : "Text label";
  if (it.type === "drawing") return "Drawing";
  if (it.type === "comment") return it.text ? `"${it.text}"` : "Comment";
  return "Note";
}

type Props = {
  board: Board;
  folder: string;
  selected: Item[];
  dispatch: Dispatch<Action>;
  format: ColorFormat;
  setFormat: (f: ColorFormat) => void;
  onCopy: (text: string, label: string) => void;
  onExtractPalette: (imageId: string) => void;
  onCropImage: (imageId: string) => void;
  onResetCrop: (imageId: string) => void;
  onReextract: (palette: PaletteItem) => void;
  onExport: (result: Promise<boolean>, label: string) => void;
  pickingPaletteId: string | null;
  onToggleEyedropper: (paletteId: string) => void;
  attachingNoteId: string | null;
  onToggleAttach: (noteId: string) => void;
  tool: "select" | "pan" | "pen";
  penStyle: PenStyle;
  onChangePenStyle: (patch: Partial<PenStyle>) => void;
  /** Duplicates this board under a new name and switches to editing the copy
   *  — undefined in the browser preview, which has no disk to save a second
   *  copy onto (same guard as the "Back to boards" command). */
  onSaveAs?: () => void;
  /** Opens the version-history modal (task 52) — undefined in the browser
   *  preview, same guard as `onSaveAs` (no disk to read snapshots from). */
  onShowVersionHistory?: () => void;
  /** Settings → Export's output scale multiplier, applied to both PNG/PDF buttons below. */
  exportScale: number;
  /** Flushes any pending autosave before "Export board package" zips the
   *  board's folder, so the archive reflects the latest edits. */
  flushSave: () => Promise<void>;
  /** Every delete button in this panel (and the Layers panel beneath it)
   *  goes through this instead of dispatching "remove" directly, so Settings
   *  → Canvas & pen's "Ask before deleting items" applies consistently
   *  everywhere an item can be deleted — not just the keyboard shortcut and
   *  command palette. */
  onRequestDelete: (ids: string[]) => void;
  /** Clicking a Recent-activity row (ActivityPanel) selects and zooms to
   *  whichever of that change's items still exist on the board. */
  onJumpToItems: (ids: string[]) => void;
};

export function Inspector({
  board, folder, selected, dispatch, format, setFormat, onCopy, onExtractPalette, onCropImage, onResetCrop, onReextract, onExport, pickingPaletteId, onToggleEyedropper,
  attachingNoteId, onToggleAttach, tool, penStyle, onChangePenStyle, onSaveAs, onShowVersionHistory, exportScale, onRequestDelete, flushSave, onJumpToItems,
}: Props) {
  const item = selected.length === 1 ? selected[0] : null;
  const { installed, google, googleLoaded, retryGoogle } = useFontCatalog(item?.type === "font");
  const penOptions = tool === "pen" && <PenToolOptions penStyle={penStyle} onChangePenStyle={onChangePenStyle} />;

  // The Layers panel is persistent, like Photoshop's own — it stays visible
  // (and usable to pick a different layer) no matter what's selected, so it
  // renders once below here rather than being folded into any one branch.
  if (selected.length > 1) {
    return (
      <aside className="inspector" aria-label="Inspector">
        <MultiSelectContent board={board} selected={selected} dispatch={dispatch} onRequestDelete={onRequestDelete} />
        {penOptions}
        <div className="field">
          <span className="label">Layers</span>
          <LayersPanel board={board} selected={selected} dispatch={dispatch} onRequestDelete={onRequestDelete} />
        </div>
      </aside>
    );
  }

  if (!item) {
    return (
      <aside className="inspector" aria-label="Inspector">
        <label className="field">
          <span className="label">Board name</span>
          <input value={board.name} onChange={(e) => dispatch({ type: "rename", name: e.target.value })} />
        </label>
        <label className="field">
          <span className="label">Sample text for font cards</span>
          <input value={board.sampleText} onChange={(e) => dispatch({ type: "setSampleText", text: e.target.value })} />
        </label>
        <div className="field">
          <span className="label">Export board</span>
          <div className="row">
            <button className="btn" title={keys("Export board as PNG (⌘E)")} onClick={() => onExport(exportBoardAsPng(board, folder, exportScale), "board as PNG")}>
              PNG
            </button>
            <button className="btn" onClick={() => onExport(exportBoardAsPdf(board, folder, exportScale), "board as PDF")}>PDF</button>
            <button
              className="btn"
              title="Export a read-only HTML view — selectable text, real images, nothing editable; open in any browser, no install needed"
              onClick={() => onExport(exportBoardAsHtml(board, folder), "board as a read-only HTML view")}
            >
              View
            </button>
            <button
              className="btn"
              title="Export board package (.zip) — board.json, images and thumbnails, for sharing or backup"
              onClick={() => onExport(exportBoardPackage(folder, board.name, flushSave), "board package")}
            >
              Package
            </button>
          </div>
        </div>
        {onSaveAs && (
          <button className="btn" title={keys("Save an independent copy of this board under a new name (⌘⇧S)")} onClick={onSaveAs}>
            <Save size={14} />
            Save as…
          </button>
        )}
        {onShowVersionHistory && (
          <button className="btn" title="Save or restore named checkpoints of this board" onClick={onShowVersionHistory}>
            <History size={14} />
            Version history…
          </button>
        )}
        {penOptions}
        <div className="field">
          <span className="label">Layers</span>
          <LayersPanel board={board} selected={selected} dispatch={dispatch} onRequestDelete={onRequestDelete} />
        </div>
        <ActivityPanel history={board.history} items={board.items} onJump={onJumpToItems} />
      </aside>
    );
  }

  const pinToggle = (
    <label className="check">
      <input type="checkbox" checked={!!item.pinned} onChange={(e) => dispatch({ type: "update", id: item.id, patch: { pinned: e.target.checked } })} />
      <Pin size={14} />
      Pin to dock
    </label>
  );

  const lockToggle = (
    <label className="check">
      <input type="checkbox" checked={!!item.locked} onChange={(e) => dispatch({ type: "update", id: item.id, patch: { locked: e.target.checked } })} />
      {item.locked ? <Lock size={14} /> : <LockOpen size={14} />}
      Lock position
    </label>
  );

  return (
    <aside className="inspector" aria-label="Inspector">
      <div className="label">Selected · {item.type}</div>

      {item.type === "image" && (
        <>
          <div className="title">{item.name}</div>
          <button className="btn" onClick={() => onExtractPalette(item.id)}>
            <PaletteIcon size={14} />
            Extract palette
          </button>
          <button className="btn" onClick={() => onCropImage(item.id)}>
            <CropIcon size={14} />
            Crop image
          </button>
          {item.crop && (
            <button className="btn" onClick={() => onResetCrop(item.id)}>
              Reset crop
            </button>
          )}
          <label className="field">
            <span className="label">Opacity</span>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round((item.opacity ?? 1) * 100)}
              onChange={(e) => dispatch({ type: "update", id: item.id, patch: { opacity: Number(e.target.value) / 100 } })}
            />
          </label>
          {item.sourceUrl && (
            <div className="field">
              <span className="label">Source</span>
              <div className="row">
                <p className="muted" style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={item.sourceUrl}>
                  {item.sourceUrl}
                </p>
                <button className="btn" onClick={() => onCopy(item.sourceUrl!, "source link")}>
                  <Copy size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {item.type === "note" && (
        <>
          <p className="muted">Double-click the note on the board to edit it.</p>
          <label className="field">
            <span className="label">Note color</span>
            <div className="row">
              <ColorField
                value={item.bg ?? "#FFF8D6"}
                aria-label="Note color"
                onChange={(hex) => dispatch({ type: "update", id: item.id, patch: notePalette(hex) })}
              />
              {item.bg && (
                <button
                  className="btn"
                  onClick={() => dispatch({ type: "update", id: item.id, patch: { bg: undefined, border: undefined } })}
                >
                  Reset
                </button>
              )}
            </div>
          </label>
          {item.attachedTo ? (
            (() => {
              const target = board.items.find((it) => it.id === item.attachedTo);
              return (
                <div className="row">
                  <p className="muted" style={{ flex: 1 }}>
                    Attached to {target ? describeItem(target) : "an item"}
                  </p>
                  <button className="btn" onClick={() => dispatch({ type: "update", id: item.id, patch: { attachedTo: undefined } })}>
                    <Unlink size={14} />
                    Detach
                  </button>
                </div>
              );
            })()
          ) : (
            <button
              className={`btn${attachingNoteId === item.id ? " on" : ""}`}
              aria-pressed={attachingNoteId === item.id}
              title="Click another item on the canvas to attach this note to it (A) — or drag the note's own handle on the canvas onto a target"
              onClick={() => onToggleAttach(item.id)}
            >
              <Link size={14} />
              {attachingNoteId === item.id ? "Click an item to attach…" : "Attach to item"}
            </button>
          )}
        </>
      )}

      {item.type === "palette" && (
        <PaletteInspector
          palette={item}
          dispatch={dispatch}
          format={format}
          setFormat={setFormat}
          onCopy={onCopy}
          onReextract={onReextract}
          onExport={onExport}
          isPicking={pickingPaletteId === item.id}
          onToggleEyedropper={() => onToggleEyedropper(item.id)}
        />
      )}

      {item.type === "font" && (
        <FontInspector
          item={item}
          dispatch={dispatch}
          installed={installed}
          google={google}
          googleLoaded={googleLoaded}
          retryGoogle={retryGoogle}
          onCopy={onCopy}
        />
      )}

      {item.type === "section" && (
        <label className="field">
          <span className="label">Section name</span>
          <input
            className="title-input"
            value={item.name}
            onChange={(e) => dispatch({ type: "update", id: item.id, patch: { name: e.target.value } })}
          />
        </label>
      )}

      {item.type === "shape" && (
        <>
          <label className="check">
            <input type="checkbox" checked={item.filled} onChange={(e) => dispatch({ type: "update", id: item.id, patch: { filled: e.target.checked } })} />
            Filled
          </label>
          {item.filled && (
            <label className="field">
              <span className="label">Fill</span>
              <ColorField value={item.fill} aria-label="Shape fill" onChange={(hex) => dispatch({ type: "update", id: item.id, patch: { fill: hex } })} />
            </label>
          )}
          <label className="field">
            <span className="label">Border</span>
            <ColorField value={item.stroke} aria-label="Shape border" onChange={(hex) => dispatch({ type: "update", id: item.id, patch: { stroke: hex } })} />
          </label>
        </>
      )}

      {item.type === "line" && (
        <>
          <label className="field">
            <span className="label">Color</span>
            <ColorField value={item.stroke} aria-label="Line color" onChange={(hex) => dispatch({ type: "update", id: item.id, patch: { stroke: hex } })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={item.arrow} onChange={(e) => dispatch({ type: "update", id: item.id, patch: { arrow: e.target.checked } })} />
            Arrowhead
          </label>
        </>
      )}

      {item.type === "text" && (
        <>
          <p className="muted">Double-click the label on the board to edit it.</p>
          <label className="field">
            <span className="label">Size · {item.fontSize}px</span>
            <input
              type="range"
              min={10}
              max={64}
              value={item.fontSize}
              onChange={(e) => dispatch({ type: "update", id: item.id, patch: { fontSize: Number(e.target.value) } })}
            />
          </label>
        </>
      )}

      {item.type === "drawing" && (
        <>
          <label className="field">
            <span className="label">Color</span>
            <ColorField value={item.stroke} aria-label="Drawing color" onChange={(hex) => dispatch({ type: "update", id: item.id, patch: { stroke: hex } })} />
          </label>
          <label className="field">
            <span className="label">Width · {(item.strokeWidth ?? 2.5).toFixed(1)}px</span>
            <input
              type="range"
              min={1}
              max={12}
              step={0.5}
              value={item.strokeWidth ?? 2.5}
              onChange={(e) => dispatch({ type: "update", id: item.id, patch: { strokeWidth: Number(e.target.value) } })}
            />
          </label>
        </>
      )}

      {item.type === "comment" && (
        <>
          <p className="muted">Double-click the comment on the board to edit it.</p>
          <label className="check">
            <input
              type="checkbox"
              checked={!!item.resolved}
              onChange={(e) => dispatch({ type: "update", id: item.id, patch: { resolved: e.target.checked } })}
            />
            <CheckCircle2 size={14} />
            Resolved
          </label>
        </>
      )}

      {/* Pinning puts an item in the Dock/Float grid, which only ever shows
          images/palettes/fonts/notes — a pinned section (or any wireframe
          item below) would just vanish there, so the toggle would look
          broken rather than inert. */}
      <TagsField
        tags={item.tags}
        suggestions={boardTags(board.items).map((t) => t.tag)}
        onChange={(tags) => dispatch({ type: "update", id: item.id, patch: { tags } })}
      />
      {!["section", "shape", "line", "text", "drawing", "comment"].includes(item.type) && pinToggle}
      {lockToggle}
      <button
        className="btn danger"
        disabled={item.locked}
        title={item.locked ? "Unlock to delete" : undefined}
        onClick={() => onRequestDelete([item.id])}
      >
        <Trash2 size={14} />
        Delete
      </button>
      {penOptions}
      <div className="field">
        <span className="label">Layers</span>
        <LayersPanel board={board} selected={selected} dispatch={dispatch} onRequestDelete={onRequestDelete} />
      </div>
    </aside>
  );
}

type PenStyle = { stroke: string; strokeWidth: number };

/** The pen tool's own options, shown whenever it's the active tool —
 *  independent of whatever's selected, same reasoning as the always-visible
 *  Layers panel below it, since switching to the Pen tool doesn't clear
 *  the current selection. Sets the color/width used for the next stroke
 *  (and the live in-progress preview, so what you see while drawing matches
 *  what you get) — a per-session default, not per-drawing; an existing
 *  drawing's own color/width is still edited through its own Inspector
 *  panel above, unaffected by this. */
function PenToolOptions({ penStyle, onChangePenStyle }: { penStyle: PenStyle; onChangePenStyle: (patch: Partial<PenStyle>) => void }) {
  return (
    <div className="field">
      <span className="label">Pen · {penStyle.strokeWidth.toFixed(1)}px</span>
      <div className="row">
        <ColorField value={penStyle.stroke} aria-label="Pen color" onChange={(hex) => onChangePenStyle({ stroke: hex })} />
        <input
          type="range"
          min={1}
          max={12}
          step={0.5}
          value={penStyle.strokeWidth}
          aria-label="Pen width"
          onChange={(e) => onChangePenStyle({ strokeWidth: Number(e.target.value) })}
        />
      </div>
    </div>
  );
}

function MultiSelectContent({ board, selected, dispatch, onRequestDelete }: { board: Board; selected: Item[]; dispatch: Dispatch<Action>; onRequestDelete: (ids: string[]) => void }) {
  const ids = selected.map((i) => i.id);
  const allLocked = selected.every((i) => i.locked);
  const anyLocked = selected.some((i) => i.locked);
  // "Already one group" means Ungroup; anything else (ungrouped items, a mix
  // of groups, part of a group plus something outside it) means Group —
  // grouping always reassigns every selected item to one fresh group.
  const firstGroup = selected[0].groupId;
  const isOneGroup = !!firstGroup && selected.every((i) => i.groupId === firstGroup);

  const arrange = (axis: AlignAxis) => {
    const patches = alignItems(selected, ids, axis);
    if (patches.length) dispatch({ type: "arrange", patches });
  };

  return (
    <>
      <div className="label">{selected.length} items selected</div>

      <div className="label">Align</div>
      <div className="row">
        <button className="btn" title="Align left" onClick={() => arrange("left")}>
          <AlignHorizontalJustifyStart size={14} />
        </button>
        <button className="btn" title="Align center" onClick={() => arrange("hcenter")}>
          <AlignHorizontalJustifyCenter size={14} />
        </button>
        <button className="btn" title="Align right" onClick={() => arrange("right")}>
          <AlignHorizontalJustifyEnd size={14} />
        </button>
        <button className="btn" title="Align top" onClick={() => arrange("top")}>
          <AlignVerticalJustifyStart size={14} />
        </button>
        <button className="btn" title="Align middle" onClick={() => arrange("vcenter")}>
          <AlignVerticalJustifyCenter size={14} />
        </button>
        <button className="btn" title="Align bottom" onClick={() => arrange("bottom")}>
          <AlignVerticalJustifyEnd size={14} />
        </button>
      </div>

      {selected.length > 2 && (
        <div className="row">
          <button
            className="btn"
            title="Distribute horizontally"
            onClick={() => {
              const patches = distributeItems(selected, ids, "horizontal");
              if (patches.length) dispatch({ type: "arrange", patches });
            }}
          >
            <AlignHorizontalDistributeCenter size={14} />
            Distribute
          </button>
          <button
            className="btn"
            title="Distribute vertically"
            onClick={() => {
              const patches = distributeItems(selected, ids, "vertical");
              if (patches.length) dispatch({ type: "arrange", patches });
            }}
          >
            <AlignVerticalDistributeCenter size={14} />
            Distribute
          </button>
          <button
            className="btn"
            title="Tidy into a grid"
            onClick={() => {
              const patches = tidyToGrid(selected, ids);
              if (patches.length) dispatch({ type: "arrange", patches });
            }}
          >
            <LayoutGrid size={14} />
            Tidy
          </button>
        </div>
      )}

      <div className="row">
        {isOneGroup ? (
          <button className="btn" onClick={() => dispatch({ type: "ungroup", ids })}>
            <Ungroup size={14} />
            Ungroup
          </button>
        ) : (
          <button className="btn" onClick={() => dispatch({ type: "group", ids })}>
            <Group size={14} />
            Group
          </button>
        )}
        <button className="btn" onClick={() => dispatch({ type: "toggleLock", ids })}>
          {allLocked ? <LockOpen size={14} /> : <Lock size={14} />}
          {allLocked ? "Unlock all" : "Lock all"}
        </button>
      </div>
      <BulkTagsField board={board} selected={selected} dispatch={dispatch} />
      <button
        className="btn danger"
        disabled={allLocked}
        title={anyLocked && !allLocked ? "Deletes only the unlocked ones" : allLocked ? "Unlock to delete" : undefined}
        onClick={() => onRequestDelete(ids)}
      >
        <Trash2 size={14} />
        Delete
      </button>
    </>
  );
}

/**
 * Bulk tagging (task 46 left this as "not attempted" — only the
 * single-item Inspector could set tags, so tagging several items at once
 * meant doing it one at a time). Shows the union of tags already on *any*
 * selected item as removable chips — removing one strips it from every
 * selected item that carries it, not just one — plus the same
 * `TagAutocompleteInput` the single-item field uses to add a tag to every
 * selected item in one go. One `updateMany` dispatch per edit (not one
 * `update` per item) so this is a single undo step, same "compute many
 * patches, one dispatch" shape as align/distribute/tidy's own `arrange`.
 */
function BulkTagsField({ board, selected, dispatch }: { board: Board; selected: Item[]; dispatch: Dispatch<Action> }) {
  const union: string[] = [];
  const seenLower = new Set<string>();
  for (const it of selected) {
    for (const t of it.tags ?? []) {
      const key = t.toLowerCase();
      if (!seenLower.has(key)) {
        seenLower.add(key);
        union.push(t);
      }
    }
  }

  const applyToAll = (fn: (tags: string[] | undefined) => string[]) => {
    dispatch({ type: "updateMany", patches: selected.map((it) => ({ id: it.id, patch: { tags: fn(it.tags) } })) });
  };

  return (
    <label className="field">
      <span className="label">Tags</span>
      <div className="tags-field">
        {union.map((t) => (
          <span key={t} className="item-tag-chip">
            {t}
            <button type="button" aria-label={`Remove tag ${t} from all selected`} onClick={() => applyToAll((tags) => removeTag(tags, t))}>
              <X size={11} />
            </button>
          </span>
        ))}
        <TagAutocompleteInput
          suggestions={boardTags(board.items).map((t) => t.tag)}
          excluded={union}
          hasChips={union.length > 0}
          onCommit={(tag) => applyToAll((tags) => addTag(tags, tag))}
          onBackspaceEmpty={() => {
            if (union.length) applyToAll((tags) => removeTag(tags, union[union.length - 1]));
          }}
        />
      </div>
      <p className="muted">Applies to all {selected.length} selected items.</p>
    </label>
  );
}

function FontInspector({ item, dispatch, installed, google, googleLoaded, retryGoogle, onCopy }: {
  item: FontItem; dispatch: Dispatch<Action>; installed: FontFamilyMeta[]; google: FontFamilyMeta[];
  googleLoaded: boolean; retryGoogle: () => void; onCopy: (text: string, label: string) => void;
}) {
  // The family's real weights/italic availability, if it's in either list yet
  // (installed scan still running, Google catalog still loading, or a
  // freely-typed name that isn't in either) — falls back to the full
  // 100-900 range and "italic allowed" rather than wrongly restricting the
  // controls for a font we just don't have data for.
  const meta = findFontMeta(installed, google, item.family);
  const weights = meta?.weights.length ? meta.weights : ALL_WEIGHTS;
  const hasItalic = meta?.hasItalic ?? true;
  const patch = (p: Partial<FontItem>) => dispatch({ type: "update", id: item.id, patch: p });

  return (
    <>
      <label className="field">
        <span className="label">Font family</span>
        <FontPicker value={item.family} onChange={(family) => patch({ family })} installed={installed} google={google} />
      </label>
      <p className="muted">
        {installed.length} installed ·{" "}
        {!googleLoaded ? (
          "loading Google Fonts…"
        ) : google.length ? (
          `${google.length} Google Fonts`
        ) : (
          <>
            Google Fonts unavailable (offline?) ·{" "}
            <button className="link" onClick={retryGoogle}>
              <RefreshCw size={12} />
              Retry
            </button>
          </>
        )}
      </p>
      <label className="field">
        <span className="label">Role</span>
        <select value={item.role} onChange={(e) => patch({ role: e.target.value as FontRole })}>
          <option value="heading">Heading</option>
          <option value="body">Body</option>
          <option value="accent">Accent</option>
        </select>
      </label>
      <label className="field">
        <span className="label">
          Weight · {item.weight}
          {weights.length <= 1 ? " (only weight this font has)" : ""}
        </span>
        <input
          type="range"
          min={weights[0]}
          max={weights[weights.length - 1]}
          list={`font-weights-${item.id}`}
          value={item.weight}
          disabled={weights.length <= 1}
          onChange={(e) => patch({ weight: closestWeight(weights, Number(e.target.value)) })}
        />
        <datalist id={`font-weights-${item.id}`}>
          {weights.map((w) => (
            <option key={w} value={w} />
          ))}
        </datalist>
      </label>
      <label className="check">
        <input type="checkbox" checked={!!item.italic} disabled={!hasItalic} onChange={(e) => patch({ italic: e.target.checked })} />
        Italic{!hasItalic ? " (this font has none)" : ""}
      </label>
      <label className="field">
        <span className="label">Letter spacing · {(item.letterSpacing ?? 0).toFixed(2)}em</span>
        <input
          type="range"
          min={-0.05}
          max={0.2}
          step={0.01}
          value={item.letterSpacing ?? 0}
          onChange={(e) => patch({ letterSpacing: Number(e.target.value) })}
        />
      </label>
      <label className="field">
        <span className="label">Line height · {(item.lineHeight ?? 1.2).toFixed(2)}</span>
        <input
          type="range"
          min={0.9}
          max={2}
          step={0.05}
          value={item.lineHeight ?? 1.2}
          onChange={(e) => patch({ lineHeight: Number(e.target.value) })}
        />
      </label>
      <button className="btn" onClick={() => onCopy(item.family, item.family)}>
        <Copy size={14} />
        Copy font name
      </button>
    </>
  );
}

function PaletteInspector({ palette, dispatch, format, setFormat, onCopy, onReextract, onExport, isPicking, onToggleEyedropper }: {
  palette: PaletteItem; dispatch: Dispatch<Action>; format: ColorFormat; setFormat: (f: ColorFormat) => void;
  onCopy: (text: string, label: string) => void; onReextract: (p: PaletteItem) => void;
  onExport: (result: Promise<boolean>, label: string) => void;
  isPicking: boolean; onToggleEyedropper: () => void;
}) {
  const hexes = palette.swatches.map((s) => s.hex);
  const suggestions = suggestColors(hexes);
  const [fg, setFg] = useState(0);
  const [bg, setBg] = useState(Math.max(0, hexes.length - 1));
  const ratio = contrastRatio(hexes[fg] ?? "#000000", hexes[bg] ?? "#FFFFFF");

  const setSwatches = (swatches: PaletteItem["swatches"]) => dispatch({ type: "update", id: palette.id, patch: { swatches } });

  return (
    <>
      <input
        className="title-input"
        value={palette.name}
        aria-label="Palette name"
        onChange={(e) => dispatch({ type: "update", id: palette.id, patch: { name: e.target.value } })}
      />
      <div className="segmented" role="group" aria-label="Copy format">
        {(["hex", "rgb", "hsl"] as const).map((f) => (
          <button key={f} className={f === format ? "on" : ""} onClick={() => setFormat(f)}>{f.toUpperCase()}</button>
        ))}
      </div>
      <ul className="swatch-list">
        {palette.swatches.map((s, i) => (
          <li key={i}>
            <ColorField
              value={s.hex}
              aria-label={`Edit color ${i + 1}`}
              onChange={(hex) => setSwatches(palette.swatches.map((x, j) => (j === i ? { ...x, hex: hex.toUpperCase() } : x)))}
            />
            <button className="link" onClick={() => onCopy(formatColor(s.hex, format), formatColor(s.hex, format))}>
              <Copy size={12} />
              {formatColor(s.hex, format)}
            </button>
            <button
              className={`lock-btn${s.locked ? " on" : ""}`}
              aria-pressed={s.locked}
              onClick={() => setSwatches(palette.swatches.map((x, j) => (j === i ? { ...x, locked: !x.locked } : x)))}
            >
              {s.locked ? <Lock size={12} /> : <LockOpen size={12} />}
              {s.locked ? "Locked" : "Lock"}
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        <button className="btn" onClick={() => setSwatches([...palette.swatches, { hex: "#888888", locked: false }])}>
          <Plus size={14} />
          Add color
        </button>
        <button
          className={`btn${isPicking ? " on" : ""}`}
          aria-pressed={isPicking}
          title="Pick a color from the canvas (I)"
          onClick={onToggleEyedropper}
        >
          <Pipette size={14} />
          {isPicking ? "Pick a pixel…" : "Eyedropper"}
        </button>
      </div>
      {suggestions.length > 0 && (
        <div className="suggestions-row">
          <span className="label">Suggestions</span>
          <div className="row">
            {suggestions.map((hex) => (
              <button
                key={hex}
                className="suggestion-swatch"
                style={{ background: hex }}
                title={`Add ${hex}`}
                onClick={() => setSwatches([...palette.swatches, { hex, locked: false }])}
              >
                <Plus size={12} />
              </button>
            ))}
          </div>
        </div>
      )}
      {palette.sourceId && (
        <div className="row">
          <button className="btn" onClick={() => onReextract(palette)}>
            <RefreshCw size={14} />
            Re-extract unlocked
          </button>
        </div>
      )}
      <button className="btn" onClick={() => onCopy(paletteAsCss(palette.name, hexes), "palette as CSS")}>
        <Copy size={14} />
        Copy all as CSS variables
      </button>
      <div className="field">
        <span className="label">Export as file</span>
        <div className="row">
          <button className="btn" title="Export as an Adobe Swatch Exchange file" onClick={() => onExport(exportPaletteAsAse(palette), "palette as ASE")}>ASE</button>
          <button className="btn" onClick={() => onExport(exportPaletteAsCssFile(palette), "palette as CSS")}>CSS</button>
          <button className="btn" onClick={() => onExport(exportPaletteAsJson(palette), "palette as JSON")}>JSON</button>
        </div>
      </div>

      <div className="contrast">
        <div className="label">Contrast check</div>
        <div className="row">
          <select value={fg} onChange={(e) => setFg(Number(e.target.value))} aria-label="Text color">
            {hexes.map((h, i) => <option key={i} value={i}>Text {h}</option>)}
          </select>
          <select value={bg} onChange={(e) => setBg(Number(e.target.value))} aria-label="Background color">
            {hexes.map((h, i) => <option key={i} value={i}>On {h}</option>)}
          </select>
        </div>
        <div className="contrast-preview" style={{ color: hexes[fg], background: hexes[bg] }}>Aa Sample</div>
        <div><strong>{ratio.toFixed(1)} : 1</strong> · {contrastVerdict(ratio)}</div>
      </div>
    </>
  );
}

/**
 * Free-text tags (Eagle-style), the same for every item type — rendered once
 * in the single-selection view rather than per-type, since tags are an
 * `ItemBase` field, not content. Type-and-Enter (or a comma) commits a tag;
 * Backspace on an empty draft deletes the last one, the common chip-input
 * convention; each chip also has its own × to remove it directly.
 *
 * `suggestions` (every distinct tag already used anywhere on the board) backs
 * the autocomplete dropdown in `TagAutocompleteInput` below — added so
 * typing "ref" surfaces an already-used "Reference" tag instead of silently
 * inviting a near-duplicate like "refs" or "Ref " (task 46 shipped tags with
 * no suggestion UI at all; this closes that gap).
 */
function TagsField({ tags, suggestions, onChange }: { tags: string[] | undefined; suggestions: string[]; onChange: (tags: string[]) => void }) {
  return (
    <label className="field">
      <span className="label">Tags</span>
      <div className="tags-field">
        {(tags ?? []).map((t) => (
          <span key={t} className="item-tag-chip">
            {t}
            <button type="button" aria-label={`Remove tag ${t}`} onClick={() => onChange(removeTag(tags, t))}>
              <X size={11} />
            </button>
          </span>
        ))}
        <TagAutocompleteInput
          suggestions={suggestions}
          excluded={tags ?? []}
          hasChips={!!tags?.length}
          onCommit={(tag) => onChange(addTag(tags, tag))}
          onBackspaceEmpty={() => {
            if (tags?.length) onChange(removeTag(tags, tags[tags.length - 1]));
          }}
        />
      </div>
    </label>
  );
}

/**
 * The text input + suggestion dropdown shared by both tag fields above —
 * split out specifically so the single-item and bulk (multi-select) tag
 * fields don't each carry their own copy of the same autocomplete logic.
 * Matching candidates (substring, case-insensitive, already-applied ones
 * excluded) only show once there's a non-empty draft, capped at 6 — this is
 * meant to catch "you probably mean this existing tag", not browse the
 * board's whole tag list. Arrow keys move the highlight, Enter commits
 * whichever is highlighted (or the typed text if no suggestion is
 * highlighted), Escape clears the draft without closing the whole field —
 * same "don't let an inner Escape bubble to something else" caution
 * `ConfirmDialog` already takes (task 36), just via `stopPropagation` here
 * since there's no dialog-level handler to protect against.
 */
function TagAutocompleteInput({
  suggestions,
  excluded,
  hasChips,
  onCommit,
  onBackspaceEmpty,
}: {
  suggestions: string[];
  excluded: string[];
  hasChips: boolean;
  onCommit: (tag: string) => void;
  onBackspaceEmpty: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [highlight, setHighlight] = useState(0);

  const excludedLower = new Set(excluded.map((t) => t.toLowerCase()));
  const query = draft.trim().toLowerCase();
  const matches = query
    ? suggestions.filter((t) => !excludedLower.has(t.toLowerCase()) && t.toLowerCase().includes(query)).slice(0, 6)
    : [];
  const activeHighlight = Math.min(highlight, Math.max(matches.length - 1, 0));

  const commit = (tag: string) => {
    if (!tag.trim()) return;
    onCommit(tag);
    setDraft("");
    setHighlight(0);
  };

  return (
    <div className="tag-autocomplete">
      <input
        className="item-tag-input"
        value={draft}
        placeholder={hasChips ? "" : "Add a tag…"}
        onChange={(e) => {
          if (e.target.value.endsWith(",")) {
            const next = e.target.value.slice(0, -1);
            if (next.trim()) {
              commit(next);
              return;
            }
          }
          setDraft(e.target.value);
          setHighlight(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && matches.length) {
            e.preventDefault();
            setHighlight((h) => (Math.min(h, matches.length - 1) + 1) % matches.length);
          } else if (e.key === "ArrowUp" && matches.length) {
            e.preventDefault();
            setHighlight((h) => (Math.min(h, matches.length - 1) - 1 + matches.length) % matches.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            commit(matches[activeHighlight] ?? draft);
          } else if (e.key === "Escape" && draft) {
            e.stopPropagation();
            setDraft("");
          } else if (e.key === "Backspace" && draft === "") {
            onBackspaceEmpty();
          }
        }}
        onBlur={() => commit(draft)}
      />
      {matches.length > 0 && (
        <ul className="tag-suggest-list" role="listbox">
          {matches.map((t, i) => (
            <li
              key={t}
              role="option"
              aria-selected={i === activeHighlight}
              className={i === activeHighlight ? "highlighted" : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                commit(t);
              }}
            >
              {t}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
